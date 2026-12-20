import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { HmrContext } from 'vite';

export interface MiotDocParam {
    /** 参数名 */
    name: string;
    /** 参数类型（{} 内文本，解析不到留空） */
    type: string;
    /** 是否必填 */
    required: boolean;
    /** 默认值 */
    default: string | null;
    /** 参数描述 */
    desc: string;
}

export interface MiotDocTypeField {
    name: string;
    type: string;
    desc: string;
    /** 嵌套字段（类型为对象 / 对象数组时递归下钻，如 HomeInfo[] → HomeInfo 字段） */
    children: MiotDocTypeField[];
}

export interface MiotDocEntry {
    /** 中文名（侧栏 / 标题） */
    title: string;
    name: string;
    module: string;
    endpoint: string;
    /** 描述（端点 / 降级说明等，业务首行已归入 title） */
    description: string;
    params: MiotDocParam[];
    returns: string;
    /** @returns 数据体类型（MiotResult<HomeList> → HomeList） */
    returnsType: string | null;
    /** @returns 类型后的说明（如「（家庭 id）」），无则空串 */
    returnsDesc: string;
    /** @returns 数据体字段详情（嵌套对象 children 可下钻） */
    returnsFields: MiotDocTypeField[];
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const CLIENT_DIR = join(__dirname, '..', 'packages', 'miot', 'src', 'client');
const TYPES_DIR = join(__dirname, '..', 'packages', 'miot', 'src', 'types');

/** 非业务参数（控制选项，不展示在文档里） */
const SKIP_PARAMS = new Set(['options', 'enc', 'cache', 'encMethod']);

/** 从注释首行提取中文标题：「家庭列表，新版优先」/「家庭设备房间翻页 has_more=true 时…」→ 取首个中文连续片段；无中文回退函数名 */
function extractTitle(commentRaw: string, fallback: string): string {
    const firstLine = commentRaw
        .split('\n')
        .slice(1)
        .map((l) => l.trim())
        .find((l) => l && l !== '*/' && l !== '/**' && !l.startsWith('* @') && !l.startsWith('*@')) ?? '';
    const text = firstLine.replace(/^\*\s*/, '').trim();
    // 遇首个 ，；,;(（ 截断后，取首个中文（可含数字）连续片段
    const cut = text.split(/[，；,;(（]/)[0]!.trim();
    const cn = cut.match(/[一-龥][一-龥0-9]*/)?.[0] ?? '';
    return cn || fallback;
}

/** 类型名缓存：name → fields（跨文件解析，避免重复扫描） */
const TYPE_CACHE = new Map<string, MiotDocTypeField[]>();
/** 类型名跨文件导入别名（如 EnvInfo → ./smh） */
const TYPE_IMPORTS = new Map<string, string>();

function loadTypeImports(): void {
    if (TYPE_IMPORTS.size) return;
    for (const f of readdirSync(TYPES_DIR).filter((x) => x.endsWith('.ts'))) {
        const src = readFileSync(join(TYPES_DIR, f), 'utf8');
        const mod = f.replace(/\.ts$/, '');
        const re = /import type \{([^}]+)\} from '\.\/(\w+)'/g;
        let m;
        while ((m = re.exec(src)) !== null) {
            for (const name of m[1]!.split(',')) {
                const trimmed = name.trim().split(/\s+as\s+/)[0]!.trim();
                if (trimmed) TYPE_IMPORTS.set(trimmed, mod);
            }
        }
    }
}

/** 类型字段下钻深度：数据体 → 嵌套对象 → 嵌套对象（3 层，再深避免噪音） */
const MAX_TYPE_DEPTH = 2;

/** 类型引用：`HomeInfo[]` / `HomeInfo | null` / `HomeInfo` → HomeInfo */
function extractTypeRef(type: string): string | null {
    const m = type.match(/([A-Za-z_$][\w$]*)/);
    return m && /^[A-Z]/.test(m[1]!) ? m[1]! : null;
}

/** 无显式默认值时按类型推断：数组 → []，对象 → {}（其余留 null，由页面回退 ''） */
function inferDefault(type: string): string | null {
    const t = type.trim().toLowerCase();
    // 数组：string[] / Array / array（大小写不敏感）
    if (t.endsWith('[]') || t.includes('array')) return '[]';
    if (t === 'object') return '{}';
    return null;
}

/** 在类型系统里解析 interface 字段（含嵌套下钻；stack 防自引用环） */
function resolveTypeFields(name: string, depth = 0, stack: Set<string> = new Set()): MiotDocTypeField[] | null {
    if (TYPE_CACHE.has(name)) return TYPE_CACHE.get(name)!;
    if (stack.has(name)) return null; // 自引用环
    loadTypeImports();

    const resolveFile = (fileName: string): MiotDocTypeField[] | null => {
        const path = join(TYPES_DIR, `${fileName}.ts`);
        if (!existsSync(path)) return null;
        const src = readFileSync(path, 'utf8');
        // 匹配 export interface NAME { ... }（花括号配对）
        const re = new RegExp(`export\\s+interface\\s+${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{`);
        const m = src.match(re);
        if (!m) return null;
        const start = m.index! + m[0].length;
        let braceDepth = 1;
        let i = start;
        while (i < src.length && braceDepth > 0) {
            if (src[i] === '{') braceDepth++;
            else if (src[i] === '}') braceDepth--;
            i++;
        }
        const body = src.slice(start, i - 1);
        const bodyLines = body.split('\n');
        const fields: MiotDocTypeField[] = [];
        for (let li = 0; li < bodyLines.length; li++) {
            const fm = bodyLines[li]!.match(/^\s*(\w+)\??\s*:\s*([^;]+);/);
            if (!fm) continue;
            let type = fm[2]!.trim();
            type = type.replace(/number\[\]/, 'number[]').replace(/string\[\]/, 'string[]');
            // 描述：字段行上方的 /** ... */ 注释
            let desc = '';
            let prev = li - 1;
            while (prev >= 0) {
                const pt = bodyLines[prev]!.trim();
                if (pt.startsWith('/**')) {
                    desc = pt.replace(/^\/\*\*?\s*/, '').replace(/\s*\*\/\s*$/, '').trim();
                    break;
                }
                if (pt && !pt.startsWith('*')) break;
                prev--;
            }
            // 嵌套下钻：类型为对象 / 对象数组（如 HomeInfo[]）且未超深度 → 递归解析
            const children: MiotDocTypeField[] = [];
            if (depth < MAX_TYPE_DEPTH) {
                const ref = extractTypeRef(type);
                if (ref) {
                    const childFields = resolveTypeFields(ref, depth + 1, new Set([...stack, name]));
                    if (childFields?.length) children.push(...childFields);
                }
            }
            fields.push({ name: fm[1]!, type, desc, children });
        }
        return fields;
    };

    // 直接搜类型文件，再搜 import 来源
    for (const fileName of readdirSync(TYPES_DIR).map((f) => f.replace(/\.ts$/, ''))) {
        const fields = resolveFile(fileName);
        if (fields) { TYPE_CACHE.set(name, fields); return fields; }
    }
    const fromImport = TYPE_IMPORTS.get(name);
    if (fromImport) {
        const fields = resolveFile(fromImport);
        if (fields) { TYPE_CACHE.set(name, fields); return fields; }
    }
    TYPE_CACHE.set(name, []);
    return [];
}

/** 解析数据类型：`Promise<MiotResult<HomeList>>` → HomeList */
function parseDataType(returns: string): string | null {
    // 从右往左找第一个 <Name>（嵌套泛型最内层）
    const matches = [...returns.matchAll(/<([A-Za-z_$][\w$]*)>/g)];
    if (!matches.length) return null;
    const type = matches[matches.length - 1]![1]!;
    return /^\w+$/.test(type) ? type : null;
}

/** 解析单个 client/*.ts 文件 */
function parseClientFile(fileName: string): MiotDocEntry[] {
    const module = fileName.replace(/\.ts$/, '');
    const src = readFileSync(join(CLIENT_DIR, fileName), 'utf8');
    const lines = src.split(/\r?\n/);

    const results: MiotDocEntry[] = [];
    let i = 0;

    while (i < lines.length) {
        const declMatch = lines[i].match(/^export\s+(?:async\s+)?function\s+(\w+)\s*\(/);
        if (!declMatch) { i++; continue; }

        const fnName = declMatch[1]!;

        // 向上找 /** ... */ 注释块
        let cEnd = i - 1;
        while (cEnd >= 0 && !lines[cEnd].trim()) cEnd--;
        if (cEnd < 0 || !lines[cEnd].trim().endsWith('*/')) { i++; continue; }

        let blockStart = cEnd;
        while (blockStart >= 0 && !lines[blockStart].trim().startsWith('/*')) blockStart--;
        const commentRaw = lines.slice(blockStart, cEnd + 1).join('\n');

        // 提取端点 URL
        const endpointMatch = commentRaw.match(/\/[\w/.\\-]+(?:\/[\w/.\\-]+)*/);

        // 提取描述（降级说明等；业务首行已归入 title，端点行单独展示，这里跳过）
        const commentLines = commentRaw.split('\n');
        const descParts: string[] = [];
        for (let l = 1; l < commentLines.length; l++) {
            const trimmed = commentLines[l]!.trim();
            if (trimmed === '*/' || trimmed === '/**') break;
            if (trimmed.startsWith('* @param') || trimmed.startsWith('*@param') || trimmed.startsWith('* @returns') || trimmed.startsWith('*@returns')) break;
            const text = trimmed.replace(/^\*\s*/, '').trim();
            // 跳过业务首行（title）和端点行（endpoint 单独展示）
            if (!text || l === 1 || text.startsWith('端点')) continue;
            descParts.push(text);
        }
        const description = descParts.join('\n');

        // 提取参数：
        //   1) @param {Object} [params] → 展开子参数行（- {boolean} [params.fg=false] - desc）
        //   2) @param {type} xxx - desc（直接参数）
        const params: MiotDocParam[] = [];

        for (let l = 0; l < commentLines.length; l++) {
            const line = commentLines[l]!.trim();

            // 匹配 @param {Object} [params] - 业务参数  或  @param {type} xxx - desc
            const paramMatch = line.match(/^\*\s*@param\s+(?:\{([^}]+)\}\s+)?(\[[^\]]+\]|[\w.$]+)\s*-\s*(.+)/);
            if (!paramMatch) continue;

            const type = paramMatch[1] ?? '';
            const rawName = paramMatch[2]!;
            const desc = paramMatch[3]!.trim();

            // 解析方括号 → 必填 / 默认值 / 名称
            let name = rawName;
            let required = true;
            let defaultVal: string | null = null;

            if (rawName.startsWith('[')) {
                required = false;
                const inner = rawName.slice(1, -1);
                const eq = inner.indexOf('=');
                if (eq > 0) {
                    defaultVal = inner.slice(eq + 1);
                    name = inner.slice(0, eq);
                } else {
                    name = inner;
                }
            }

            // params.fg → fg（取最后一段，实际请求 key）
            const baseName = name.split('.').pop()!;

            // 如果是 Object 类型且 desc 包含 "业务参数" / "控制选项"，下面有子参数行
            if (type === 'Object' && l + 1 < commentLines.length) {
                // 解析子参数行：- {boolean} [params.fg=false] - 是否返回精简数据
                const subRe = /^\*\s*-\s*\{([^}]+)\}\s*(\[[^\]]+\]|[\w.$]+)\s*-\s*(.+)/;
                let subL = l + 1;
                while (subL < commentLines.length) {
                    const subLine = commentLines[subL]!.trim();
                    if (!subLine || subLine === '*/' || subLine === '*') break;
                    // 遇到下一个 @param 或 @returns 就停
                    if (subLine.startsWith('*@') || subLine.startsWith('* @')) break;

                    const subMatch = subLine.match(subRe);
                    if (subMatch) {
                        const subType = subMatch[1]!.trim();
                        const subRawName = subMatch[2]!;
                        const subDesc = subMatch[3]!.trim();

                        let subName = subRawName;
                        let subRequired = true;
                        let subDefault: string | null = null;

                        if (subRawName.startsWith('[')) {
                            subRequired = false;
                            const inner = subRawName.slice(1, -1);
                            const eq = inner.indexOf('=');
                            if (eq > 0) {
                                subDefault = inner.slice(eq + 1);
                                subName = inner.slice(0, eq);
                            } else {
                                subName = inner;
                            }
                        }
                        if (subDefault === null) subDefault = inferDefault(subType);

                        // params.fg → fg
                        subName = subName.split('.').pop()!;

                        // 跳过非业务参数（options 子项）
                        if (SKIP_PARAMS.has(subName)) { subL++; continue; }

                        params.push({ name: subName, type: subType, required: subRequired, default: subDefault, desc: subDesc });
                    }

                    subL++;
                }
                l = subL - 1; // 跳过已消费的子参数行
                continue;
            }

            // 直接参数（过滤控制选项）
            if (SKIP_PARAMS.has(baseName)) continue;
            if (defaultVal === null) defaultVal = inferDefault(type);
            params.push({ name: baseName, type, required, default: defaultVal, desc });
        }

        // 提取 @returns（数据体类型，如 Promise<MiotResult<HomeList>> → HomeList；类型后可跟说明「家庭ID」）
        const returnsMatch = commentRaw.match(/\*\s*@returns\s+`([^`]+)`\s*([^*\n]*)/);
        const returns = returnsMatch?.[1] ?? '';
        const returnsDesc = (returnsMatch?.[2] ?? '').replace(/^[（(-\s]+/, '').trim();
        const returnsType = returns ? parseDataType(returns) : null;
        const returnsFields = returnsType ? (resolveTypeFields(returnsType) ?? []) : [];
        // 标量返回（如 number=家庭id）：无可解析字段，有说明时合成一行伪字段，让文档区展示
        const finalReturnsFields = returnsFields.length
            ? returnsFields
            : (returnsDesc ? [{ name: returnsDesc, type: returnsType ?? '', desc: '', children: [] }] : []);

        results.push({
            title: extractTitle(commentRaw, fnName),
            name: fnName,
            module,
            endpoint: endpointMatch?.[0] ?? '',
            description,
            params,
            returns,
            returnsType,
            returnsDesc,
            returnsFields: finalReturnsFields,
        });

        i++;
    }

    return results;
}

export function parseMiotDocs(): MiotDocEntry[] {
    const files = readdirSync(CLIENT_DIR).filter(f => f.endsWith('.ts'));
    const all: MiotDocEntry[] = [];
    for (const f of files) all.push(...parseClientFile(f));
    return all;
}

export function miotDocsPlugin() {
    return {
        name: 'miot-docs',
        resolveId(id: string) {
            if (id === 'virtual:miot-docs') return id;
        },
        load(id: string) {
            if (id === 'virtual:miot-docs') {
                return `export const MIOT_DOCS = ${JSON.stringify(parseMiotDocs())};`;
            }
        },
        /** dev：client / types 变化 → 失效虚拟模块并整页刷新 */
        handleHotUpdate(ctx: HmrContext) {
            const abs = ctx.file.replace(/\\/g, '/');
            const watched = abs.includes('/packages/miot/src/client/') || abs.includes('/packages/miot/src/types/');
            if (!watched) return;
            const mod = ctx.server.moduleGraph.getModuleById('virtual:miot-docs');
            if (mod) ctx.server.moduleGraph.invalidateModule(mod);
            ctx.server.hot.send({ type: 'full-reload' });
        },
    };
}
