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
    /** 伪字段：标量返回（如 number=家庭id）由 returnsDesc 合成的占位字段；数组返回（X[]）的「数组」包装行也是伪字段，非真实类型字段（UI 用 tag 区分） */
    pseudo?: boolean;
    /** 注释里写的默认值（约定：`@default x` 或 `(默认 x)` 半角括号式），签名参数解析优先取它 */
    default?: string | null;
    /** 枚举字面量成员（类型别名展开后的字面量数组，UI 可用它生成多选框） */
    enumValues?: string[];
    /** 可选字段（字段声明带 ?），返回字段树不展示，签名参数解析区分必填用 */
    optional?: boolean;
    /** 嵌套字段（类型为对象 / 对象数组时递归下钻，如 HomeInfo[] → HomeInfo 字段） */
    children: MiotDocTypeField[];
}

/** 参数分组（param 数组元素）：一个 @param（直接参数 / Object 聚合）一组 */
export interface MiotDocParamGroup {
    /** 参数名（Object 聚合时为聚合参数名，如 params / options） */
    key: string;
    /** 组标题（业务参数 / 控制选项 / 参数名） */
    title: string;
    /** 组类型（object / number 等） */
    type: string;
    /** 组必填 */
    required: boolean;
    /** 该组字段集合（Object 聚合的子参数在此） */
    fields: MiotDocParam[];
}

/** 返回结构（returns 对象） */
export interface MiotDocReturn {
    /** 原始返回类型串（Promise<MiotResult<HomeList>>） */
    title: string;
    /** 说明（首行逗号后的补充） */
    description: string;
    /** 数据体类型（HomeList） */
    type: string | null;
    /** 是否 MiotResult 包装返回（带 code/result 结构的接口；反引号式或普通文本式 @returns 均可识别） */
    isMiotResult: boolean;
    /** 数据体字段详情（嵌套对象 children 可下钻） */
    fields: MiotDocTypeField[];
}

export interface MiotDocEntry {
    /** 中文名（侧栏 / 标题，首行逗号前部分） */
    title: string;
    /** 首行逗号后的补充说明 */
    description: string;
    name: string;
    module: string;
    endpoint: string;
    /** 是否走 miotPost / miotPostPage（签名 + 加密的米家请求，返回 MiotResult 包装）；get / post 直连（miotspec.org、passport 等）为 false */
    isMiotRequest: boolean;
    /** 端点 / 降级说明等内容（业务首行已拆为 title + description） */
    content: string;
    /** 参数分组（每个 @param / 签名参数一组，页面按组渲染多张表） */
    param: MiotDocParamGroup[];
    /** 返回结构（title 原始类型串 / type 数据体类型 / fields 字段树） */
    returns: MiotDocReturn;
}

/** 文件级模块文档（client/*.ts 一个文件 → 一个模块） */
export interface MiotDocModule {
    /** 模块中文名（文件头注释首行逗号前，解析规则同方法） */
    title: string;
    /** 首行逗号后的补充说明（解析规则同方法） */
    description: string;
    /** 文件头注释其余内容（端点清单等，解析规则同方法 content） */
    content: string;
    /** 文件名（去扩展名，如 homeroom，同时是方法 entry.module） */
    fileName: string;
    /** 文件绝对路径 */
    filePath: string;
    /** 该文件的方法集合 */
    modules: MiotDocEntry[];
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const CLIENT_DIR = join(__dirname, '..', 'packages', 'miot', 'src', 'client');
const TYPES_DIR = join(__dirname, '..', 'packages', 'miot', 'src', 'types');

/** 非业务参数（控制选项，不展示在文档里） */
const SKIP_PARAMS = new Set(['options', 'enc', 'cache', 'encMethod']);

/** 宽泛类型：无字段信息，不作为参数展示（Record<...> / Promise<...> / MiotResult<...> / unknown / object 等） */
const VAGUE_TYPES = ['Record', 'Promise', 'MiotResult', 'Partial', 'PickArray', 'unknown', 'object', 'any', 'void'];
function isVagueType(type: string): boolean {
    const head = type.trim().match(/^([A-Za-z_$][\w$]*)/)?.[1] ?? '';
    return VAGUE_TYPES.some((v) => v.toLowerCase() === head.toLowerCase());
}

/** 从注释首行拆标题与补充说明：「家庭控制(编辑删除)，改名/图标…」→ title=家庭控制(编辑删除)，description=改名/图标…
 *  规则：遇首个中文/英文逗号切分；逗号前整段为 title（保留括号内容，无中文回退函数名），逗号后整段为 description */
function extractTitleAndDesc(commentRaw: string, fallback: string): { title: string; description: string } {
    const firstLine = commentRaw
        .split('\n')
        .slice(1)
        .map((l) => l.trim())
        .find((l) => l && l !== '*/' && l !== '/**' && !l.startsWith('* @') && !l.startsWith('*@')) ?? '';
    const text = firstLine.replace(/^\*\s*/, '').trim();
    // 遇首个中文/英文逗号切分：前段 → title，后段 → description
    const commaIdx = text.search(/[，,]/);
    const before = commaIdx === -1 ? text : text.slice(0, commaIdx).trim();
    const description = commaIdx === -1 ? '' : text.slice(commaIdx + 1).trim();
    // title：逗号前整段（无中文回退函数名）
    const title = before.match(/[一-龥]/) ? before : fallback;
    return { title, description };
}

/**
 * 解析注释块的元信息（方法级与文件头级共用同一套规则）：
 *   - title / description：extractTitleAndDesc（首行遇首个逗号切分，无中文回退 fallback）
 *   - content：业务首行（title）已拆出，端点行单独走 endpoint，其余行拼接（遇 @param / @returns 停）
 */
function parseCommentMeta(commentRaw: string, fallback: string): { title: string; description: string; content: string } {
    const { title, description } = extractTitleAndDesc(commentRaw, fallback);
    const commentLines = commentRaw.split('\n');
    const contentParts: string[] = [];
    for (let l = 1; l < commentLines.length; l++) {
        const trimmed = commentLines[l]!.trim();
        if (trimmed === '*/' || trimmed === '/**') break;
        if (trimmed.startsWith('* @param') || trimmed.startsWith('*@param') || trimmed.startsWith('* @returns') || trimmed.startsWith('*@returns')) break;
        // 行首缩进保留（流程图对齐用，如 `   POST ...` 与 ① 对齐），仅剥 `*` 及其后一个空格、去尾部空白
        const text = trimmed.replace(/^\*\s?/, '').replace(/\s+$/, '');
        // 跳过业务首行（title）和端点行（endpoint 单独展示）
        if (!text || l === 1 || text.startsWith('端点')) continue;
        contentParts.push(text);
    }
    return { title, description, content: contentParts.join('\n') };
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

/** 类型别名缓存：别名 → 字面量联合成员（export type NAME = 'a' | 'b'） */
const TYPE_ALIASES = new Map<string, string[]>();
let TYPE_ALIASES_LOADED = false;

function loadTypeAliases(): void {
    if (TYPE_ALIASES_LOADED) return;
    for (const f of readdirSync(TYPES_DIR).filter((x) => x.endsWith('.ts'))) {
        const src = readFileSync(join(TYPES_DIR, f), 'utf8');
        // export type NAME = BODY; BODY 可跨行（[^;]+ 匹配到分号）
        const re = /export\s+type\s+(\w+)\s*=\s*([^;]+);/g;
        let m;
        while ((m = re.exec(src)) !== null) {
            const parts = m[2]!.trim().split('|').map((x) => x.trim()).filter(Boolean);
            // 仅采信纯字面量联合（'a' | 'b'），其余形式不展开
            if (parts.length && parts.every((x) => /^'[^']*'$/.test(x))) {
                TYPE_ALIASES.set(m[1]!, parts.map((x) => x.slice(1, -1)));
            }
        }
    }
    TYPE_ALIASES_LOADED = true;
}

/** 类型字段下钻深度：数据体 → 嵌套对象 → 嵌套对象 → 嵌套对象（4 层，覆盖 items → consumes_data → details 类三层嵌套；再深避免噪音） */
const MAX_TYPE_DEPTH = 3;

/** 类型引用：`HomeInfo[]` / `HomeInfo | null` / `HomeInfo` → HomeInfo；
 *  泛型包装剥壳取最内层具名类型（`Record<string, MemberShip>` → MemberShip，
 *  `Promise<MiotResult<HomeList>>` → HomeList；wrapper 本身是 Record/Promise 等宽泛名） */
function extractTypeRef(type: string): string | null {
    const isRef = (s: string): string | null => {
        // 数组尾巴先剥（`RoomDevice[]` → RoomDevice；键/值成员带 [] 均按元素类型下钻）
        const t = s.trim().replace(/\[\]+$/, '');
        return /^[A-Z_$][\w$]*$/.test(t) && !VAGUE_TYPES.some((v) => v.toLowerCase() === t.toLowerCase()) ? t : null;
    };
    let cur = type.replace(/\[\]+$/, '').trim(); // 数组尾巴先剥
    for (;;) {
        // 泛型参数逐个找具名成员（如 Record<string, MemberShip> 取 MemberShip，Promise<MiotResult<Home>> 取最内层 Home）
        const inner = [...cur.matchAll(/<([^<>]*)>/g)].at(-1)?.[1] ?? '';
        if (inner) {
            const members = inner.split(',').map(isRef).filter(Boolean);
            if (members.length) return members[members.length - 1]!;
        }
        // 无泛型 / 泛型内无具名成员 → 整体首标识符（如 HomeInfo / DeviceInfo）
        const head = isRef(cur.split(/[\s|]/)[0] ?? '');
        if (head) return head;
        if (!inner) break;
        cur = inner;
    }
    return null;
}

/** 联合类型归一化：纯枚举联合（set|delete，全小写标识符用 | 连接）→ 展示为 'set' | 'delete'；
 *  含原始类型的联合（number | null 等）/ 类型名 / 数组保持 TS 写法不动 */
const PRIMITIVE_TYPES = new Set(['number', 'string', 'boolean', 'object', 'array', 'null', 'undefined', 'any', 'void', 'never', 'unknown']);
function normalizeUnionType(type: string): string {
    const t = type.trim();
    if (!/^[a-z_$][\w$]*(\s*\|\s*[a-z_$][\w$]*)*$/.test(t)) return type;
    const parts = t.split('|').map((p) => p.trim());
    if (parts.some((p) => PRIMITIVE_TYPES.has(p))) return type;
    return parts.map((p) => `'${p}'`).join(' | ');
}

/** 收集字段上方 JSDoc 注释块的全部文本（多行注释各行以换行拼接，单元格 pre-line 渲染；单行块行为不变） */
function collectCommentText(bodyLines: string[], li: number): string {
    const lines: string[] = [];
    let prev = li - 1;
    while (prev >= 0) {
        const pt = bodyLines[prev]!.trim();
        if (pt.startsWith('/**')) {
            lines.unshift(pt.replace(/^\/\*\*?\s*/, ''));
            break;
        }
        if (pt && !pt.startsWith('*')) break;
        if (pt !== '*/' && pt !== '*') lines.unshift(pt.replace(/^\*\s?/, ''));
        prev--;
    }
    return lines.filter(Boolean).join('\n').replace(/\s*\*\/\s*$/, '').trim();
}

/** 无显式默认值时按类型推断：数组 → []，对象 → {}（其余留 null，由页面回退 ''） */
function inferDefault(type: string): string | null {
    const t = type.trim().toLowerCase();
    // 数组：string[] / Array / array（大小写不敏感）
    if (t.endsWith('[]') || t.includes('array')) return '[]';
    if (t === 'object') return '{}';
    return null;
}

/**
 * 解析内联对象 body 的字段（`{ a: number, b?: { ... } }` 去掉花括号后的文本）。
 * 与 resolveTypeFields 的字段解析逻辑一致，但数据源是内联文本而非 interface 声明。
 * 支持嵌套内联对象递归下钻（depth / stack 同语义）。
 */
function resolveInlineFields(body: string, depth = 0, stack: Set<string> = new Set()): MiotDocTypeField[] {
    const bodyLines = body.split('\n');
    const fields: MiotDocTypeField[] = [];
    let li = 0;
    while (li < bodyLines.length) {
        const line = bodyLines[li]!;
        // 内联对象起始行：name?: {  或  name: {
        const inlineStart = line.match(/^\s*(\w+)(\??)\s*:\s*\{\s*$/);
        if (inlineStart) {
            const fieldName = inlineStart[1]!;
            const optional = inlineStart[2] === '?';
            // 描述（注释块可多行，各行拼接）
            const desc = collectCommentText(bodyLines, li);
            // 花括号配对找闭合行
            let braceDepth = 1;
            let inlineEnd = li + 1;
            while (inlineEnd < bodyLines.length && braceDepth > 0) {
                for (const ch of bodyLines[inlineEnd]!) {
                    if (ch === '{') braceDepth++;
                    else if (ch === '}') braceDepth--;
                }
                if (braceDepth === 0) break;
                inlineEnd++;
            }
            // 提取内联 body（{ 后到 } 前）
            const closeLine = bodyLines[inlineEnd] ?? '';
            const closeIdx = closeLine.indexOf('}');
            const inlineBody = [
                ...bodyLines.slice(li + 1, inlineEnd),
                closeIdx >= 0 ? closeLine.slice(0, closeIdx) : closeLine,
            ].join('\n');
            const children: MiotDocTypeField[] = [];
            if (depth < MAX_TYPE_DEPTH) {
                const childFields = resolveInlineFields(inlineBody, depth + 1, new Set([...stack, fieldName]));
                if (childFields.length) children.push(...childFields);
            }
            fields.push({ name: fieldName, type: 'object', desc, default: null, optional, enumValues: undefined, children });
            li = inlineEnd + 1;
            continue;
        }
        // 元组 / 多行数组：items: [ … ];（简单字段正则认不出跨行值，先试）
        const tuple = parseTupleField(bodyLines, li, depth, stack);
        if (tuple) {
            fields.push(tuple.field);
            li = tuple.end;
            continue;
        }
        // 简单字段：name: type,  或  name?: type,
        // 惰性 .+? 允许类型内泛型逗号（Record<string, MemberShip>），行尾仍需 , 或 ;
        const fm = line.match(/^\s*(\w+)(\??)\s*:\s*(.+?)[,;]\s*$/);
        if (!fm) { li++; continue; }
        const fieldName = fm[1]!;
        const optional = fm[2] === '?';
        let type = fm[3]!.trim();
        type = type.replace(/number\[\]/, 'number[]').replace(/string\[\]/, 'string[]');
        // 类型别名展开
        loadTypeAliases();
        const single = /^([A-Z_$][\w$]*)$/.exec(type);
        let enumValues: string[] | undefined;
        if (single && TYPE_ALIASES.has(single[1]!)) {
            enumValues = TYPE_ALIASES.get(single[1]!)!;
            type = enumValues.map((v) => `'${v}'`).join(' | ');
        }
        // 描述（注释块可多行，各行拼接）
        const desc = collectCommentText(bodyLines, li);
        // 嵌套下钻：具名类型引用
        const children: MiotDocTypeField[] = [];
        if (depth < MAX_TYPE_DEPTH) {
            const ref = extractTypeRef(type);
            if (ref) {
                const childFields = resolveTypeFields(ref, depth + 1, new Set([...stack, fieldName]));
                if (childFields?.length) children.push(...childFields);
            }
        }
        fields.push({ name: fieldName, type: normalizeUnionType(type), desc, default: null, optional, enumValues, children });
        li++;
    }
    return fields;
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
        let li = 0;
        while (li < bodyLines.length) {
            const line = bodyLines[li]!;
            // 内联对象起始行：name?: {  或  name: {
            const inlineStart = line.match(/^\s*(\w+)(\??)\s*:\s*\{\s*$/);
            if (inlineStart) {
                const fieldName = inlineStart[1]!;
                const optional = inlineStart[2] === '?';
                // 描述（注释块可多行，各行拼接）
                let desc = '';
                let fieldDefault: string | null = null;
                {
                    const descRaw = collectCommentText(bodyLines, li);
                    const dm = descRaw.match(/@default\s*[:：]?\s*("([^"]*)"|'([^']*)'|([^）)\s*]+))/)
                        ?? descRaw.match(/\(\s*默认\s*[:：]?\s*([^)]*)\)/);
                    if (dm) {
                        const isQuoted = dm[2] !== undefined || dm[3] !== undefined;
                        fieldDefault = isQuoted ? dm[1]! : (dm[4] ?? dm[1] ?? '').trim();
                        desc = descRaw.replace(dm[0], '')
                            .replace(/\(\s*默认\s*[:：]?\s*[^)]*\)/g, '')
                            .replace(/^[)\s]+|[)\s]+$/g, '')
                            .replace(/\(\)/g, '')
                            .replace(/[，,、]\s*$/, '')
                            .replace(/\s{2,}/g, ' ')
                            .trim();
                    } else {
                        desc = descRaw;
                    }
                }
                // 花括号配对找闭合行
                let braceDepth = 1;
                let inlineEnd = li + 1;
                while (inlineEnd < bodyLines.length && braceDepth > 0) {
                    for (const ch of bodyLines[inlineEnd]!) {
                        if (ch === '{') braceDepth++;
                        else if (ch === '}') braceDepth--;
                    }
                    if (braceDepth === 0) break;
                    inlineEnd++;
                }
                // 提取内联 body（{ 后到 } 前）
                const closeLine = bodyLines[inlineEnd] ?? '';
                const closeIdx = closeLine.indexOf('}');
                const inlineBody = [
                    ...bodyLines.slice(li + 1, inlineEnd),
                    closeIdx >= 0 ? closeLine.slice(0, closeIdx) : closeLine,
                ].join('\n');
                const children: MiotDocTypeField[] = [];
                if (depth < MAX_TYPE_DEPTH) {
                    const childFields = resolveInlineFields(inlineBody, depth + 1, new Set([...stack, fieldName]));
                    if (childFields.length) children.push(...childFields);
                }
                fields.push({ name: fieldName, type: 'object', desc, default: fieldDefault, optional, enumValues: undefined, children });
                li = inlineEnd + 1;
                continue;
            }
            // 元组 / 多行数组：items: [ … ];（简单字段正则认不出跨行值，先试）
            const tuple = parseTupleField(bodyLines, li, depth, stack);
            if (tuple) {
                fields.push(tuple.field);
                li = tuple.end;
                continue;
            }
            // 简单字段：name: type,  或  name?: type,
            // 惰性 .+? 允许类型内泛型逗号（Record<string, MemberShip>），行尾仍需 , 或 ;
            const fm = line.match(/^\s*(\w+)(\??)\s*:\s*(.+?)[,;]\s*$/);
            if (!fm) { li++; continue; }
            const fieldName = fm[1]!;
            const optional = fm[2] === '?';
            let type = fm[3]!.trim();
            type = type.replace(/number\[\]/, 'number[]').replace(/string\[\]/, 'string[]');
            // 类型别名展开（RoomBackground → 'sky_daylight' | 'sky_sunset' | ...）
            loadTypeAliases();
            const single = /^([A-Z_$][\w$]*)$/.exec(type);
            let enumValues: string[] | undefined;
            if (single && TYPE_ALIASES.has(single[1]!)) {
                enumValues = TYPE_ALIASES.get(single[1]!)!;
                type = enumValues.map((v) => `'${v}'`).join(' | ');
            }
            // 描述：字段行上方的 /** ... */ 注释（可多行，各行拼接）；注释约定默认值写法：`默认 x` 或 `@default x`
            let desc = '';
            let fieldDefault: string | null = null;
            {
                const descRaw = collectCommentText(bodyLines, li);
                // 默认值片段：JSDoc 风格 `@default 11`；或中文括号式 `（默认 11）`（仅此形式算默认值）
                const dm = descRaw.match(/@default\s*[:：]?\s*("([^"]*)"|'([^']*)'|([^）)\s*]+))/)
                    ?? descRaw.match(/\(\s*默认\s*[:：]?\s*([^)]*)\)/); // 仅半角英文括号 (默认 x)
                if (dm) {
                    // 带引号（"0" / '0'）→ 保留引号整体，消费者可区分「字符串 0」与「数字 0」；裸值原样（括号式取第 1 组）
                    const isQuoted = dm[2] !== undefined || dm[3] !== undefined;
                    fieldDefault = isQuoted ? dm[1]! : (dm[4] ?? dm[1] ?? '').trim();
                    // 只剥掉默认值片段，其余描述原样保留；收尾清孤立括号 / 尾部标点
                    desc = descRaw.replace(dm[0], '')
                        .replace(/\(\s*默认\s*[:：]?\s*[^)]*\)/g, '') // 半角括号式残留
                        .replace(/^[)\s]+|[)\s]+$/g, '') // 首尾孤立半角括号
                        .replace(/\(\)/g, '') // 剥剩的空括号
                        .replace(/[，,、]\s*$/, '') // 尾部孤立标点
                        .replace(/\s{2,}/g, ' ')
                        .trim();
                } else {
                    desc = descRaw;
                }
            }
            // 嵌套下钻：具名类型引用（如 HomeInfo[]）且未超深度 → 递归解析
            const children: MiotDocTypeField[] = [];
            if (depth < MAX_TYPE_DEPTH) {
                const ref = extractTypeRef(type);
                if (ref) {
                    const childFields = resolveTypeFields(ref, depth + 1, new Set([...stack, name]));
                    if (childFields?.length) children.push(...childFields);
                }
            }
            fields.push({ name: fieldName, type: normalizeUnionType(type), desc, default: fieldDefault, optional, enumValues, children });
            li++;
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

/**
 * 解析函数签名的参数类型 → 参数集合（数据源 2，与 JSDoc @param 备注互补）
 *   - 具名类型（CtrHomeParams）→ 从 types/*.ts 解析 interface 字段
 *   - 内联类型（{ home_id: number } & Record<string, unknown>）→ 直接解析内联字段
 *   - 每个参数：name / type / required / default
 */
function parseSignatureParams(sig: string): (MiotDocParam & { source: string })[] {
    const params: (MiotDocParam & { source: string })[] = [];
    if (!sig.trim()) return params;

    // 按顶层逗号切分（注意 {} 内逗号不切）
    const parts: string[] = [];
    let depth = 0;
    let cur = '';
    for (const ch of sig) {
        if (ch === '{' || ch === '(' || ch === '[') depth++;
        else if (ch === '}' || ch === ')' || ch === ']') depth--;
        if (ch === ',' && depth === 0) { parts.push(cur); cur = ''; continue; }
        cur += ch;
    }
    if (cur.trim()) parts.push(cur);

    for (const part of parts) {
        const seg = part.trim();
        if (!seg) continue;
        // name?: Type = default
        const pm = seg.match(/^([\w$]+)(\??)\s*:\s*(.+?)(\s*=\s*([\s\S]*))?$/);
        if (!pm) continue;
        const name = pm[1]!;
        if (SKIP_PARAMS.has(name)) continue; // options/enc/cache 等控制参数不展示
        let type = pm[3]!.trim();
        const hasQ = pm[2] === '?';
        let defaultVal: string | null = pm[5]?.trim() ?? null;

        // 内联默认值对象（{ home_id: [], owner_uid: '' }）→ 字段级默认值表
        let inlineDefaults: Record<string, string> | null = null;
        if (defaultVal && defaultVal.trim().startsWith('{')) {
            const defs: Record<string, string> = {};
            for (const dm of defaultVal.trim().matchAll(/([\w$]+)\s*:\s*("[^"]*"|'[^']*'|\[[^\]]*\]|\{[^{}]*\}|-?\d+(?:\.\d+)?|true|false|null)/g)) {
                defs[dm[1]!] = dm[2]!;
            }
            if (Object.keys(defs).length) inlineDefaults = defs;
        }

        // 拆掉内联默认值外的尾部（如 & Record<string, unknown>）→ 先取第一个顶层 & 之前的类型片段
        const ampIdx = type.indexOf(' & ');
        const namedOrInline = (ampIdx === -1 ? type : type.slice(0, ampIdx)).trim();

        // 具名类型：首字符大写 → types interface
        const typeRef = /^([A-Z_$][\w$]*)/.exec(namedOrInline)?.[1];
        if (typeRef && !/^(Record|Promise|MiotResult|Partial|PickArray)/.test(typeRef)) {
            const fields = resolveTypeFields(typeRef);
            if (fields?.length) {
                for (const f of fields) {
                    params.push({
                        name: f.name,
                        type: f.type,
                        required: !f.optional,
                        default: f.default ?? inferDefault(f.type),
                        desc: f.desc,
                        source: name,
                    });
                }
                continue; // 该参数整体已由类型展开
            }
        }

        // 内联类型（{ a: number, b?: string }）或裸类型，字段级默认值优先取签名默认值对象
        const inlineFields = parseInlineFields(namedOrInline, inlineDefaults);
        if (inlineFields.length) {
            for (const f of inlineFields) params.push({ ...f, source: name });
            continue;
        }

        // 宽泛类型（Record<...> / Promise<...> / unknown / object 等）：无字段信息，不展示为参数
        if (isVagueType(type)) continue;

        // 裸类型（如 unknown / number）
        if (defaultVal === null) defaultVal = inferDefault(type);
        params.push({ name, type: normalizeUnionType(type), required: !hasQ && defaultVal == null, default: defaultVal, desc: '', source: name });
    }
    return params;
}

/** 解析内联对象类型 `{ a: number, b?: string }` 的字段 */
function parseInlineFields(type: string, defaults: Record<string, string> | null = null): MiotDocParam[] {
    const m = type.match(/\{([\s\S]*)\}/);
    if (!m) return [];
    const body = m[1]!;
    // 去 & Record<string, unknown> 之类尾巴（已在调用方截断，这里兜底）
    const fields: MiotDocParam[] = [];
    // 顶层逗号切分（<> / [] / {} 内逗号不切，同 splitTopLevelCommas）：
    // `Record<string, boolean>` 里的逗号在泛型内，不能当字段分隔
    for (const seg of splitTopLevelCommas(body)) {
        const fm = seg.trim().match(/^([\w$]+)(\??)\s*:\s*(.+)$/);
        if (!fm) continue;
        const name = fm[1]!;
        if (SKIP_PARAMS.has(name)) continue;
        const t = fm[3]!.trim();
        const def = defaults?.[name];
        fields.push({
            name,
            type: normalizeUnionType(t),
            required: fm[2] !== '?' && def === undefined,
            default: def ?? inferDefault(t),
            desc: '',
        });
    }
    return fields;
}

/**
 * 元组 / 多行数组字段解析（`items: [` … `];` 或单行 `items: [A, B];`）：
 *   - 成员行可各带 JSDoc 注释描述（如 耗材不足 / 耗材充足），按成员顺序并入字段 desc；
 *   - 唯一成员类型 → Type[]；多类型 → A | B；
 *   - children 取首个成员类型的字段树（depth / stack 同语义）。
 */
function parseTupleField(bodyLines: string[], li: number, depth: number, stack: Set<string>): { field: MiotDocTypeField; end: number } | null {
    // 单行：`items: [A, B];`（成员内再出现 [ 会交给逐字符配对，这里按 [^[\]]* 限制）
    const inline = bodyLines[li]!.match(/^\s*(\w+)(\??)\s*:\s*\[([^\[\]]*)\][;,]?\s*$/);
    if (inline) {
        const members = inline[3]!.split(/[;,]/).map((s) => s.trim()).filter(Boolean);
        if (!members.length) return null;
        return tupleField(inline[1]!, inline[2] === '?', members, bodyLines, li, depth, stack, null);
    }
    // 多行起始行：`items: [`
    const start = bodyLines[li]!.match(/^\s*(\w+)(\??)\s*:\s*\[$/);
    if (!start) return null;
    // 括号配对找闭合行，收尾 `];` 或 `],`
    let bracketDepth = 1;
    let end = li + 1;
    while (end < bodyLines.length && bracketDepth > 0) {
        for (const ch of bodyLines[end]!) {
            if (ch === '[') bracketDepth++;
            else if (ch === ']') bracketDepth--;
        }
        if (bracketDepth === 0) break;
        end++;
    }
    if (end >= bodyLines.length) return null;
    // 成员文本（去注释行后按逗号 / 分号切）
    const members = bodyLines.slice(li + 1, end)
        .join('\n')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .split(/[;,]/)
        .map((s) => s.trim())
        .filter(Boolean);
    if (!members.length) return null;
    return tupleField(start[1]!, start[2] === '?', members, bodyLines, li, depth, stack, end);
}

/** 元组字段收尾：类型归一 / 描述收集 / children 下钻；closeRow=null 为单行（end=li+1），否则 end=closeRow+1 */
function tupleField(name: string, optional: boolean, members: string[], bodyLines: string[], li: number, depth: number, stack: Set<string>, closeRow: number | null): { field: MiotDocTypeField; end: number } {
    // 字段描述：字段行上方 /** */ 注释（可多行，各行拼接）
    let desc = collectCommentText(bodyLines, li);
    // 成员注释（按成员顺序）：从字段行扫到闭合行（单行为同行自身），收集各注释行
    const memberDescs: string[] = [];
    for (let m = li + 1; m < (closeRow === null ? li + 1 : closeRow + 1); m++) {
        const t = bodyLines[m]!.trim();
        if (t.startsWith('/**')) memberDescs.push(t.replace(/^\/\*\*?\s*/, '').replace(/\s*\*\/\s*$/, '').trim());
    }
    if (memberDescs.length) desc = desc ? `${desc}（${memberDescs.join(' / ')}）` : `（${memberDescs.join(' / ')}）`;
    // 类型：唯一成员 → Type[]；多类型 → A | B
    const uniq = [...new Set(members)];
    const type = uniq.length === 1 ? `${uniq[0]}[]` : uniq.join(' | ');
    // children：首个成员类型下钻（同 resolveTypeFields 的具名引用解析）
    const children: MiotDocTypeField[] = [];
    if (depth < MAX_TYPE_DEPTH) {
        const ref = extractTypeRef(uniq[0]!);
        if (ref) {
            const childFields = resolveTypeFields(ref, depth + 1, new Set([...stack, name]));
            if (childFields?.length) children.push(...childFields);
        }
    }
    return {
        field: { name, type: normalizeUnionType(type), desc, default: null, optional, enumValues: undefined, children },
        end: closeRow === null ? li + 1 : closeRow + 1,
    };
}

/** 顶层逗号切分（<> / [] 内逗号不切）：`Record<number, HomeroomDeviceInfo>` → ['Record<number', 'HomeroomDeviceInfo'] */
function splitTopLevelCommas(s: string): string[] {
    const parts: string[] = [];
    let depth = 0;
    let cur = '';
    for (const ch of s) {
        if (ch === '<' || ch === '[' || ch === '{') depth++;
        else if (ch === '>' || ch === ']' || ch === '}') depth--;
        if (ch === ',' && depth === 0) { parts.push(cur); cur = ''; continue; }
        cur += ch;
    }
    if (cur.trim()) parts.push(cur);
    return parts;
}

/**
 * 解析数据类型：`Promise<MiotResult<HomeList>>` → HomeList；
 * 数组形式 `Promise<MiotResult<RoomInfo[]>>` → RoomInfo[]（保留 [] 标记，
 * 展示时标明返回是数组格式，字段解析时再剥掉 [] 按元素类型取 interface 字段）
 * 多参数泛型取最后一个参数：`Record<number, HomeroomDeviceInfo>` → HomeroomDeviceInfo
 * （键类型丢弃，只关心值类型；Record<string, X> / Partial<X, Y> 等同理）
 */
function parseDataType(returns: string): string | null {
    // 逐层剥泛型壳（Wrapper<...> → 内层），直到无泛型包装
    let cur = returns.trim();
    for (;;) {
        const m = /^[A-Za-z_$][\w$]*\s*<(.+)>$/.exec(cur);
        if (!m) break;
        const parts = splitTopLevelCommas(m[1]!);
        if (!parts.length) return null;
        cur = parts[parts.length - 1]!.trim();
    }
    const arrayTail = /\[\]+$/.test(cur) ? '[]' : '';
    const type = cur.replace(/\[\]+$/, '').trim();
    if (!/^\w+$/.test(type)) return null;
    return type + arrayTail;
}

/** 解析单个 client/*.ts 文件 */
function parseClientFile(fileName: string): MiotDocEntry[] {
    const module = fileName.replace(/\.ts$/, '');
    const src = readFileSync(join(CLIENT_DIR, fileName), 'utf8');
    const lines = src.split(/\r?\n/);

    const results: MiotDocEntry[] = [];
    let i = 0;

    // 预扫描：直接调用 miotPost / miotPostPage 的函数名（isMiotRequest 间接调用判定用：
    // 如 family.ts 的 postFamily 包装，导出方法经它走 miotPost）
    const miotHelperFns = new Set<string>();
    const allFnNames = new Set<string>();
    {
        const re = /^(?:export\s+)?(?:async\s+)?function\s+(\w+)\s*(?:<[^>]*>)?\s*\(/gm;
        let m: RegExpExecArray | null;
        while ((m = re.exec(src)) !== null) {
            allFnNames.add(m[1]!);
            // 从声明行做花括号配对，取函数体
            let depth = 0;
            let opened = false;
            let e = m.index!;
            let lineStart = src.lastIndexOf('\n', m.index!) + 1;
            let lineEnd = src.indexOf('\n', m.index!);
            while (e < src.length && !(opened && depth === 0)) {
                const seg = src.slice(lineStart, lineEnd === -1 ? src.length : lineEnd);
                for (const ch of seg) {
                    if (ch === '{') { depth++; opened = true; }
                    else if (ch === '}') depth--;
                }
                if (opened && depth === 0) break;
                lineStart = lineEnd + 1;
                lineEnd = src.indexOf('\n', lineStart);
                e = lineEnd === -1 ? src.length : lineEnd;
            }
            const body = src.slice(m.index!, e);
            if (/\bmiotPost(?:Page)?\s*</.test(body)) miotHelperFns.add(m[1]!);
        }
    }

    while (i < lines.length) {
        const declMatch = lines[i].match(/^export\s+(?:async\s+)?function\s+(\w+)\s*\(/);
        if (!declMatch) { i++; continue; }

        const fnName = declMatch[1]!;

        // 函数签名（参数类型 → 参数集合，如 ctrHome(params: CtrHomeParams)）
        let sigEnd = i;
        while (sigEnd < lines.length && !lines[sigEnd].includes(')')) sigEnd++;
        const signature = lines.slice(i, sigEnd + 1).join(' ').match(/\(([\s\S]*)\)\s*:/)?.[1] ?? '';

        // 函数体（声明行到配对闭合花括号）：isMiotRequest 按实际调用的请求函数判定
        // （miotPost / miotPostPage = 签名 + 加密的米家请求；get / post 直连为 false）
        // 注意：声明行签名里的默认值 {} 是一对，计数平衡，首个深度归零行即函数体闭合
        let bodyEnd = i;
        let braceDepth = 0;
        let opened = false;
        while (bodyEnd < lines.length) {
            for (const ch of lines[bodyEnd]!) {
                if (ch === '{') { braceDepth++; opened = true; }
                else if (ch === '}') braceDepth--;
            }
            if (opened && braceDepth === 0) break;
            bodyEnd++;
        }
        const body = lines.slice(i, bodyEnd + 1).join('\n');
        // 直接调 miotPost，或经本文件的 miot helper（如 postFamily）间接调
        const isMiotRequest =
            /\bmiotPost(?:Page)?\s*</.test(body) ||
            [...miotHelperFns].some((h) => new RegExp(`\\b${h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\(`).test(body));

        // 向上找 /** ... */ 注释块
        let cEnd = i - 1;
        while (cEnd >= 0 && !lines[cEnd].trim()) cEnd--;
        if (cEnd < 0 || !lines[cEnd].trim().endsWith('*/')) { i++; continue; }

        let blockStart = cEnd;
        while (blockStart >= 0 && !lines[blockStart].trim().startsWith('/*')) blockStart--;
        const commentRaw = lines.slice(blockStart, cEnd + 1).join('\n');
        const commentLines = commentRaw.split('\n');

        // 提取端点 URL（兼容带协议的绝对地址 http(s)://host/path，无协议相对路径 /v2/... 照旧）
        const endpointMatch = commentRaw.match(/(?:https?:\/\/[\w.-]+)?\/[\w/.\\-]+(?:\/[\w/.\\-]+)*/);

        // 提取 title / description / content（文件头注释同样走这套规则）
        const { title, description, content } = parseCommentMeta(commentRaw, fnName);

        // 签名参数（数据源 2）：在 @param 循环前算好，object 组未写详细子参数时按来源名回退展开
        const sigParams = parseSignatureParams(signature);

        // 提取参数（分组）：每个 @param 一个组，页面按组渲染多张表
        //   1) @param {object} [params] - 业务参数 → 一组（子参数行进该组）
        //   2) @param {type} xxx - desc（直接参数）→ 单参数一组
        const groups: MiotDocParamGroup[] = [];

        for (let l = 0; l < commentLines.length; l++) {
            const line = commentLines[l]!.trim();

            // 匹配 @param {object} [params] - 业务参数  或  @param {type} xxx - desc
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

            // 如果是 Object / Array 类型（小写也匹配），下面有子参数行 → 子参数收进本组
            if ((type.toLowerCase() === 'object' || type.toLowerCase() === 'array') && l + 1 < commentLines.length) {
                // 解析子参数行：- {boolean} [params.fg=false] - 是否返回精简数据
                const subRe = /^\*\s*-\s*\{([^}]+)\}\s*(\[[^\]]+\]|[\w.$]+)\s*-\s*(.+)/;
                let subL = l + 1;
                const subParams: MiotDocParam[] = [];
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

                        // 子参数属作者显式声明的组，全部保留（SKIP_PARAMS 过滤的是扁平结构下的顶层
                        // 控制参数名，误伤组内的 cache/all 子参数）
                        subParams.push({ name: subName, type: normalizeUnionType(subType), required: subRequired, default: subDefault, desc: subDesc });
                    }

                    subL++;
                }
                if (subParams.length) {
                    groups.push({
                        key: baseName,
                        title: desc || baseName,
                        type: type.toLowerCase() || 'unknown',
                        required: !rawName.startsWith('['),
                        fields: subParams,
                    });
                } else {
                    // 注释未写详细子参数 → 回退签名类型展开（如 params: DeviceInfoParams → DeviceInfoParams 字段）
                    const sigFields = sigParams.filter((sp) => sp.source === baseName);
                    if (sigFields.length) {
                        groups.push({
                            key: baseName,
                            title: desc || baseName,
                            type: type.toLowerCase() || 'unknown',
                            required: !rawName.startsWith('['),
                            fields: sigFields.map(({ source, ...rest }) => rest),
                        });
                    } else {
                        groups.push({
                            key: baseName,
                            title: desc || baseName,
                            type: type.toLowerCase() || 'unknown',
                            required: !rawName.startsWith('['),
                            fields: subParams,
                        });
                    }
                }
                l = subL - 1; // 跳过已消费的子参数行
                continue;
            }

            // 直接参数（过滤控制选项）→ 单参数一组（fields 传单元素数组）
            if (SKIP_PARAMS.has(baseName)) continue;
            if (defaultVal === null) defaultVal = inferDefault(type);
            groups.push({
                key: baseName,
                title: desc || baseName,
                type: type || 'unknown',
                required,
                fields: [{ name: baseName, type: normalizeUnionType(type), required, default: defaultVal, desc }],
            });
        }

        // 合并签名参数（数据源 2）：JSDoc 未覆盖的参数补充进最后一组（无组则单独成组），同名以 JSDoc 为准
        if (sigParams.length) {
            const known = new Set(groups.flatMap((g) => g.fields.map((p) => p.name)));
            const merged = sigParams.filter((sp) => !known.has(sp.name));
            if (merged.length) {
                const clean = merged.map(({ source, ...rest }) => rest);
                if (groups.length) {
                    groups[groups.length - 1]!.fields.push(...clean);
                } else {
                    groups.push({ key: '参数', title: '参数', type: 'object', required: false, fields: clean });
                }
            }
        }

        // 提取 @returns（数据体类型，如 Promise<MiotResult<HomeList>> → HomeList；类型后可跟说明「家庭ID」）
        const returnsMatch = commentRaw.match(/\*\s*@returns\s+`([^`]+)`\s*([^*\n]*)/);
        const returns = returnsMatch?.[1] ?? '';
        // 说明位首尾括号都剥（「（家庭 id）」→「家庭 id」，避免伪字段名带孤立括号）
        const returnsDesc = (returnsMatch?.[2] ?? '').replace(/^[（(-\s]+/, '').replace(/[）)\s]+$/, '').trim();
        const returnsType = returns ? parseDataType(returns) : null;
        // 是否 MiotResult 包装返回（Promise<MiotResult<HomeList>> → true；Device[] / void / MiCredential 等 → false）
        const isMiotResult = /MiotResult\s*</.test(returns);
        // 剥掉数组尾巴（X[] → X），按元素 interface 解析字段（数组返回的元素即该类型）
        const baseType = returnsType?.replace(/\[\]+$/, '') ?? null;
        const elementFields = baseType ? (resolveTypeFields(baseType) ?? []) : [];
        // 内联对象提取（interface 解析落空时）：`Record<string, { a: number; ... }>` 或直接 `{ ... }`
        //   分号分隔归一化为逗号后统一走 parseInlineFields（分号式 `{ a: number; b: string }` 与
        //   逗号式 `{ a: number, b: string }` 都收；行式多行注释另有 resolveInlineFields 兜底）
        function extractInlineReturnFields(raw: string): MiotDocTypeField[] {
            // 剥壳：Promise<MiotResult< 前缀（内层不管类型名还是直接对象）与尾部 >（多于一个，如 X[]）
            const inner = raw.replace(/^Promise<(?:[\w$]+<)?MiotResult</, '').replace(/>+$/, '');
            let body = inner.trim();
            // 交集尾巴（`{a: number} & Record<string, unknown>`）：& 及之后的透传类型丢弃，只解析对象主体
            let depth = 0;
            let ampIdx = -1;
            for (let k = 0; k < body.length; k++) {
                const ch = body[k]!;
                if (ch === '<' || ch === '[' || ch === '{') depth++;
                else if (ch === '>' || ch === ']' || ch === '}') depth--;
                else if (ch === '&' && depth === 0) { ampIdx = k; break; }
            }
            if (ampIdx >= 0) body = body.slice(0, ampIdx).trim();
            const rec = body.match(/^Record<string,\s*([\s\S]*)$/);
            if (rec) body = rec[1]!.trim();
            if (!body.startsWith('{') || !body.endsWith('}')) return [];
            return parseInlineFields('{' + body.slice(1, -1).replace(/;/g, ',') + '}').map((f) => ({ name: f.name, type: f.type, desc: f.desc, children: [] }));
        }
        const inlineReturnFields = elementFields.length ? [] : extractInlineReturnFields(returns);
        // 数组返回（X[]）：顶层合成「数组」行（type 带 [] 明确数组格式），children 为单个元素的字段树，展开下钻
        const isArrayReturn = !!returnsType && returnsType.endsWith('[]');
        const returnsFields = isArrayReturn && (elementFields.length || baseType)
            ? [{ name: '数组', type: returnsType, desc: '返回数组格式，下方为单个元素的字段结构', pseudo: true, children: elementFields }]
            : elementFields;
        // @returns 后的子字段行（- {string} share_key - desc）：手动声明返回字段，无 interface 也能展示（object 等类型）
        const returnsInlineFields: MiotDocTypeField[] = [];
        const returnsLineIdx = commentLines.findIndex(l => /^\*\s*@returns\b/.test(l.trim()));
        if (returnsLineIdx >= 0) {
            const subRe = /^\*\s*-\s*\{([^}]+)\}\s*(\[[^\]]+\]|[\w.$]+)\s*-\s*(.+)/;
            for (let subL = returnsLineIdx + 1; subL < commentLines.length; subL++) {
                const subLine = commentLines[subL]!.trim();
                if (!subLine || subLine === '*/' || subLine === '*') break;
                if (subLine.startsWith('*@') || subLine.startsWith('* @')) break;
                const subMatch = subLine.match(subRe);
                if (subMatch) {
                    const subName = subMatch[2]!.split('.').pop()!;
                    if (!SKIP_PARAMS.has(subName)) {
                        const subType = subMatch[1]!.trim();
                        // 具名类型下钻（如 DeviceInfo[] → DeviceInfo 字段树），同 interface 字段链语义
                        const children: MiotDocTypeField[] = [];
                        const ref = extractTypeRef(subType);
                        if (ref) {
                            const childFields = resolveTypeFields(ref);
                            if (childFields?.length) children.push(...childFields);
                        }
                        returnsInlineFields.push({ name: subName, type: normalizeUnionType(subType), desc: subMatch[3]!.trim(), children });
                    }
                }
            }
        }
        // 优先级：手动子字段行 > interface 解析字段 > 内联对象提取字段 > 标量伪字段
        const finalReturnsFields = returnsInlineFields.length
            ? returnsInlineFields
            : (returnsFields.length
                ? returnsFields
                : (inlineReturnFields.length
                    ? inlineReturnFields
                    : (returnsDesc ? [{ name: returnsDesc, type: returnsType ?? '', desc: '', pseudo: true, children: [] }] : [])));
        // returns 收拢为对象：title（原始类型串）/ description / type（解析的数据体类型）/ fields（字段树，走上面优先级链）
        const returnsObj = {
            title: returns,
            description: returnsDesc,
            type: returnsType,
            isMiotResult,
            fields: finalReturnsFields,
        };

        results.push({
            title,
            description,
            name: fnName,
            module,
            endpoint: endpointMatch?.[0] ?? '',
            isMiotRequest,
            content,
            param: groups,
            returns: returnsObj,
        });

        i++;
    }

    return results;
}

/**
 * 解析全部 client/*.ts → 文件名键表（一个文件 → 一个模块条目，下标即 fileName）：
 *   文件头注释 → title / description / content（与方法级同一套解析规则）
 *   fileName / filePath → 文件名（去扩展名）/ 绝对路径
 *   modules → 该文件的方法集合（MiotDocEntry[]）
 *   MIOT_DOCS[fileName] 直接取模块，替代线性 find；展示顺序由视图层按 MODULE_ORDER 排序负责
 */
export function parseMiotDocs(): Record<string, MiotDocModule> {
    const docs: Record<string, MiotDocModule> = {};
    for (const f of readdirSync(CLIENT_DIR).filter((x) => x.endsWith('.ts'))) {
        const fileName = f.replace(/\.ts$/, '');
        // 文件头 /** ... */ 注释块（首个 import / export 声明之前）
        const src = readFileSync(join(CLIENT_DIR, f), 'utf8');
        const lines = src.split(/\r?\n/);
        let commentRaw = '';
        for (let i = 0; i < lines.length; i++) {
            const t = lines[i]!.trim();
            if (t.startsWith('import ') || t.startsWith('export ')) break;
            if (t.startsWith('/**')) {
                let e = i;
                while (e < lines.length && !lines[e]!.trim().endsWith('*/')) e++;
                commentRaw = lines.slice(i, e + 1).join('\n');
                break;
            }
        }
        const { title, description, content } = parseCommentMeta(commentRaw, fileName);
        docs[fileName] = {
            title,
            description,
            content,
            fileName,
            filePath: join(CLIENT_DIR, f),
            modules: parseClientFile(f),
        };
    }
    return docs;
}

/** 清空类型解析缓存（types 文件变化后必须清，否则 load 重新解析仍读旧缓存） */
function clearTypeCaches(): void {
    TYPE_CACHE.clear();
    TYPE_IMPORTS.clear();
    TYPE_ALIASES.clear();
    TYPE_ALIASES_LOADED = false;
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
        /** dev：client / types 变化 → 清空类型解析缓存、失效虚拟模块并整页刷新 */
        handleHotUpdate(ctx: HmrContext) {
            const abs = ctx.file.replace(/\\/g, '/');
            if (abs.includes('/packages/miot/src/types/')) clearTypeCaches();
            if (!abs.includes('/packages/miot/src/client/') && !abs.includes('/packages/miot/src/types/')) return;
            const mod = ctx.server.moduleGraph.getModuleById('virtual:miot-docs');
            if (mod) ctx.server.moduleGraph.invalidateModule(mod);
            ctx.server.hot.send({ type: 'full-reload' });
        },
    };
}
