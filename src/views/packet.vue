<template>
    <!-- 全局 user-select: none，调试页需开放文本选择 -->
    <div class="p-6 space-y-4 pkt-selectable">
        <div class="flex items-center justify-between">
            <h1 class="text-xl font-semibold">{{ t('packet.title') }}</h1>
            <NTag v-if="notLoggedIn" size="small" type="warning">{{ t('packet.loginFirst') }}</NTag>
        </div>

        <NTabs v-model:value="tab" type="line" animated>
            <!-- ================= 接口调试 ================= -->
            <NTabPane name="send" :tab="t('packet.tabSend')">
                <NSpin :show="sending">
                    <NCard size="small">
                        <div class="space-y-3">
                            <div class="flex items-center gap-2">
                                <NSelect v-model:value="selectedGroup" :options="groupOptions" :render-option="renderGroupOption" style="width: 180px" @update:value="onGroupChange" />
                                <NSelect v-if="!isCustom" v-model:value="selectedFn" v-model:show="selectedShow" :options="endpointOptions" filterable @update:value="onEndpointChange">
                                    <template v-if="selectedShow" #arrow>
                                        <span class="i-line-md:search-twotone"></span>
                                    </template>
                                </NSelect>
                                <NInput v-else v-model:value="customPath" placeholder="/v2/home/xxx" />
                            </div>
                            <!-- 接口描述 -->
                            <NAlert :show-icon="false" type="info">
                                <div class="text-lg text-white flex items-center gap-2" v-if="selectedEndpoint?.name">
                                    接口方法
                                    <NButton type="info" text @click="copyText(selectedEndpoint?.name)">{{ selectedEndpoint?.name }}</NButton>
                                </div>
                                <div class="whitespace-pre-line text-sm" v-if="selectedEndpoint?.endpoint">{{ selectedEndpoint?.endpoint }}</div>
                                <div class="whitespace-pre-line text-sm" v-if="selectedEndpoint?.description">{{ selectedEndpoint?.description }}</div>
                                <div class="whitespace-pre-line text-sm" v-if="selectedEndpoint?.content">{{ selectedEndpoint?.content }}</div>
                            </NAlert>
                            <!-- 参数表（选中接口的 data 参数说明） -->
                            <NDataTable :columns="paramColumns" :data="selectedParams" size="small"/>
                            <div class="mb-1 text-xs text-gray-400">{{ t('packet.dataLabel') }}</div>
                            <NInput v-model:value="dataText" type="textarea" :autosize="{ minRows: 4, maxRows: 8 }" placeholder='{"home_id": 0}' />
                            <div class="flex items-center gap-4">
                                <NRadioGroup v-model:value="encMethod" size="small">
                                    <NRadioButton value="aes">{{ t('packet.encAes') }}</NRadioButton>
                                    <NRadioButton value="rc4">{{ t('packet.encRc4') }}</NRadioButton>
                                </NRadioGroup>
                                <NButton type="primary" :loading="sending" @click="sendRequest" size="small">{{ t('packet.send') }}</NButton>
                            </div>
                        </div>
                    </NCard>

                    <NCard v-if="resultText" size="small" class="mt-3 max-h-80" content-scrollable segmented>
                        <template #header>
                            <div class="flex items-center gap-2">
                                <NTag :type="ok ? 'success' : 'error'" size="small">{{ ok ? t('packet.ok') : t('packet.fail') }}</NTag>
                                <span class="text-xs text-gray-400">{{ elapsedMs != null ? t('packet.elapsed', { ms: elapsedMs }) : '' }}</span>
                            </div>
                        </template>
                        <template #header-extra>
                            <NButton type="success" text @click="onCopyResult">{{ copied ? t('packet.copied') : t('packet.copyJson') }}</NButton>
                        </template>
                        <JsonViewer :raw="resultText" :expandDepth="2" :copyable="false"/>
                    </NCard>
                </NSpin>
            </NTabPane>

            <!-- ================= API 文档 ================= -->
            <NTabPane name="docs" :tab="t('packet.tabDocs')">
                <div class="flex gap-4 h-[calc(100vh-220px)]">
                    <!-- 左侧：NMenu 模块 → 方法 -->
                    <div class="w-56 shrink-0 overflow-auto border-r border-gray-200 dark:border-gray-700 pr-3">
                        <NMenu :options="docMenuOptions" :value="activeFn?.name ?? ''" :expanded-keys="[]" :indent="18" @update:value="onDocMenuSelect" />
                    </div>
                    <!-- 右侧：方法详情 -->
                    <div class="flex-1 overflow-auto" v-if="activeFn">
                        <div class="space-y-4">
                            <div class="flex items-center gap-2">
                                <h3 class="text-lg font-semibold">{{ activeFn.title }}</h3>
                                <NTag size="small" round>{{ activeFn.name }}</NTag>
                            </div>
                            <p v-if="activeFn.description" class="whitespace-pre-line text-sm text-gray-600 dark:text-gray-400">{{ activeFn.description }}</p>
                            <p class="whitespace-pre-line text-sm text-gray-600 dark:text-gray-400">{{ activeFn.content }}</p>
                            <div v-if="activeFn.endpoint">
                                <span class="text-xs text-gray-400">端点</span>
                                <code class="ml-2 rounded bg-gray-100 px-2 py-0.5 text-sm dark:bg-gray-800">{{ activeFn.endpoint }}</code>
                            </div>
                            <NDataTable v-if="activeFn.params?.length" :columns="docParamColumns" :data="activeFn.params" :bordered="false" size="small" />
                            <div v-if="activeFn.returns">
                                <span class="text-xs text-gray-400">返回</span>
                                <code class="ml-2 rounded bg-gray-100 px-2 py-0.5 text-sm dark:bg-gray-800">{{ activeFn.returns }}</code>
                            </div>
                            <!-- 返回字段详情（嵌套对象可展开下钻） -->
                            <div v-if="activeFn.returnsFields.length" class="space-y-1">
                                <div class="text-xs text-gray-400">返回字段（{{ activeFn.returnsType }}）</div>
                                <NDataTable :columns="typeFieldColumns" :data="activeFieldTree" :bordered="false" :expanded-row-keys="expandedRowKeys" :expanded-row-render="typeExpandedRowRender" :row-props="typeRowProps" size="small" />
                            </div>
                        </div>
                    </div>
                </div>
            </NTabPane>

            <!-- ================= 抓包解密 ================= -->
            <NTabPane name="decrypt" :tab="t('packet.tabDecrypt')">
                <NCard size="small">
                    <div class="space-y-3">
                        手动抓包 /pass/serviceLogin?_json=true[&appName=com.xiaomi.smarthome]&sid=mijia&_locale=zh_CN 返回
                        ssecurity
                        <div class="flex items-center gap-2">
                            <div class="flex-1">
                                <div class="mb-1 text-xs text-gray-400">{{ t('packet.ssecurityLabel') }}</div>
                                <NInput v-model:value="capturedSsecurity" placeholder="ssecurity（登录后自动填充）" />
                            </div>
                            <NButton size="small" secondary @click="fillSsecurity">{{ t('packet.fillSsecurity') }}</NButton>
                            <NButton type="primary" :loading="decrypting" @click="decryptCaptured">{{ t('packet.decrypt') }}</NButton>
                        </div>
                        <div>
                            <div class="mb-1 text-xs text-gray-400">{{ t('packet.requestLabel') }}</div>
                            <NInput v-model:value="requestText" type="textarea" :autosize="{ minRows: 5, maxRows: 12 }" :placeholder="t('packet.requestPlaceholder')" />
                        </div>
                        <div>
                            <div class="mb-1 text-xs text-gray-400">{{ t('packet.responseLabel') }}</div>
                            <NInput v-model:value="responseText" type="textarea" :autosize="{ minRows: 5, maxRows: 12 }" :placeholder="t('packet.responsePlaceholder')" />
                        </div>
                        <div v-if="detectedEnc" class="text-xs text-gray-400">
                            {{ t('packet.detectedEnc') }}：<NTag size="tiny" :type="detectedEnc === 'aes' ? 'info' : 'default'">
                                {{ detectedEnc.toUpperCase() }}</NTag>
                        </div>
                    </div>
                </NCard>

                <NCard v-if="requestEntries.length || requestDataText || responseDataText" size="small" class="mt-3">
                    <template #header>{{ t('packet.decryptResult') }}</template>

                    <div v-if="requestEntries.length" class="mb-4">
                        <div class="mb-2 text-xs font-semibold text-gray-500">{{ t('packet.requestResult') }}</div>
                        <div v-for="entry in requestEntries" :key="entry.key" class="mb-3">
                            <div class="mb-1 text-xs font-semibold text-gray-500">{{ entry.key }}</div>
                            <pre v-if="entry.key === 'data' && requestDataJson" class="max-h-96 overflow-auto rounded bg-gray-50 p-2 text-xs dark:bg-black/20">{{ JSON.stringify(requestDataJson, null, 4) }}</pre>
                            <pre v-else class="max-h-96 overflow-auto rounded bg-gray-50 p-2 text-xs dark:bg-black/20">{{ entry.value }}</pre>
                        </div>
                    </div>

                    <div v-if="responseDataText">
                        <div class="mb-2 text-xs font-semibold text-gray-500">{{ t('packet.responseResult') }}</div>
                        <pre class="max-h-96 overflow-auto rounded bg-gray-50 p-2 text-xs dark:bg-black/20">{{ responseDataText }}</pre>
                    </div>
                </NCard>
            </NTabPane>
        </NTabs>
    </div>
</template>
<script setup lang="ts">
import { ref, computed } from 'vue';
import { NButton, NCard, NInput, NSelect, NRadioGroup, NRadioButton, NTabs, NTabPane, NSpin, NTag, NDataTable, NMenu, NAlert, NText } from 'naive-ui';
import type { SelectRenderOption } from 'naive-ui';
import JsonViewer from '../components/common/JsonViewer.vue';
import { h } from 'vue';
import { useI18n } from '../composables/useI18n';
import { useAuthStore } from '../stores/modules/auth.ts';
import { useHomeStore } from '../stores/modules/home.ts';
import { miotPost, getMiotClient, decryptMiotParams, parseMiotContent, signNonce, type DecryptContext } from '@deusmi/miot';

/** 文档数据：两级（API_MODULES 排序，未知模块沉底） */
const API_MODULES = [
    'homeroom', 'device', 'home', 'smh', 'scene',
    'auth', 'user', 'camera', 'share', 'product', 'group',
    'thirdcloud', 'notification', 'message', 'voicectrl', 'bluetoothmesh',
];

/**
 * 调试请求路由：选中方法在 client 上有封装 → 调用 getMiotClient().<module>.<name>(data)
 *（走封装方法：自带参数校验/缓存/降级逻辑）；否则回退原始 miotPost 直发。
 * 模块清单与文档侧共用 API_MODULES（client 子模块与文档模块一一对应）。
 * @param fallbackPath - 自定义路径组（selectedEndpoint 为 null 时）直发用的路径
 */
function resolveApiCall(entry: MiotDocEntry | null, data: unknown, fallbackPath = ''): Promise<unknown> {
    if (entry && API_MODULES.includes(entry.module)) {
        const mod = (getMiotClient() as unknown as Record<string, Record<string, unknown>>)[entry.module];
        const fn = mod?.[entry.name] as ((d: unknown) => Promise<unknown>) | undefined;
        if (typeof fn === 'function') return fn(data);
    }
    const path = entry?.endpoint ?? fallbackPath;
    return miotPost(path, data, { enc: encMethod.value, cache: false, dedupe: false });
}
import { MIOT_DOCS } from 'virtual:miot-docs';
import type { MiotDocEntry, MiotDocModule, MiotDocTypeField } from 'virtual:miot-docs';
import { copyText } from '../utils/tools';

/** 文档数据：两级（API_MODULES 排序，未知模块沉底）；MIOT_DOCS 为 fileName 键表，O(1) 取模块 */
const docModules = computed<MiotDocModule[]>(() => {
    const ordered: MiotDocModule[] = [];
    for (const k of API_MODULES) {
        const m = MIOT_DOCS[k];
        if (m) ordered.push(m); // 展示顺序由 API_MODULES 负责
    }
    for (const m of Object.values(MIOT_DOCS)) {
        if (!API_MODULES.includes(m.fileName)) ordered.push(m); // 未知模块沉底
    }
    return ordered;
});

/** NMenu 选项：模块 → 方法（两级） */
const docMenuOptions = computed(() =>
    docModules.value.map(mod => ({
        type: 'group',
        label: mod.fileName,
        key: `group-${mod.fileName}`,
        children: mod.modules.map(fn => ({
            label: fn.title,
            key: fn.name,
        })),
    })),
);

/** 当前选中方法 */
const activeFn = ref<MiotDocEntry | null>(null);

/** 参数表列（接口调试 / 文档共用） */
const { t } = useI18n();
const paramColumns = [
    { title: t('packet.paramName'), key: 'name', minWidth: 120 },
    { title: t('packet.paramType'), key: 'type', minWidth: 120, render: (row: { type: string }) => h(NTag, { bordered: false }, { default: () => row.type || '-' }) },
    {
        title: t('packet.paramRequired'),
        key: 'required',
        minWidth: 60,
        render: (row: { required: boolean }) =>
            h(NTag, { bordered: !row.required, type: row.required ? 'error' : 'default' }, { default: () => (row.required ? t('packet.yes') : t('packet.no')) }),
    },
    { title: t('packet.paramDefault'), key: 'default', minWidth: 80, render: (row: { default: string | null }) => row.default ?? '' },
    { title: t('packet.paramDesc'), key: 'desc', minWidth: 240 },
];
const docParamColumns = paramColumns;

/** 数据体字段表列（伪字段：字段名用 NTag 包装区分） */
const typeFieldColumns = [
    {
        title: t('packet.fieldName'),
        key: 'name',
        width: 240,
        render: (row: MiotDocTypeField) =>
            row.pseudo
                ? h(NTag, { size: 'small', bordered: false }, { default: () => row.name })
                : (row.name || '-'),
    },
    { title: t('packet.fieldType'), key: 'type', width: 180 },
    { title: t('packet.fieldDesc'), key: 'desc' },
];

/** 为返回字段树生成唯一路径 key（防嵌套同名冲突） */
function buildFieldKeys(fields: MiotDocTypeField[], prefix = ''): (MiotDocTypeField & { key: string })[] {
    return fields.map((f) => {
        const key = prefix ? `${prefix}.${f.name}` : f.name;
        return { ...f, key, children: buildFieldKeys(f.children ?? [], key) };
    });
}

/** 当前方法的返回字段树（带唯一 key） */
const activeFieldTree = computed(() => buildFieldKeys(activeFn.value?.returnsFields ?? []));

/** 展开行 key（受控模式） */
const expandedRowKeys = ref<string[]>([]);

/** 有嵌套子字段的行 → 点击展开下钻（唯一路径 key，防嵌套同名冲突） */
function typeRowProps(row: MiotDocTypeField & { key: string }) {
    if (!row.children?.length) return {};
    return {
        style: 'cursor: pointer',
        // 阻止冒泡：点击子表行时不得触发父行 onClick
        onClick: (e: MouseEvent) => {
            e.stopPropagation();
            const idx = expandedRowKeys.value.indexOf(row.key);
            if (idx >= 0) expandedRowKeys.value.splice(idx, 1);
            else expandedRowKeys.value.push(row.key);
        },
    };
}

/** 展开区：渲染嵌套对象字段表（同样受控展开） */
function typeExpandedRowRender(row: MiotDocTypeField & { key: string; children: MiotDocTypeField[] }) {
    return () => h(NDataTable, {
        columns: typeFieldColumns,
        data: row.children,
        size: 'small',
        bordered: false,
        'expanded-row-keys': expandedRowKeys.value,
        'row-props': typeRowProps,
    });
}

function onDocMenuSelect(key: string) {
    for (const mod of docModules.value) {
        const fn = mod.modules.find(f => f.name === key);
        if (fn) {
            activeFn.value = fn;
            expandedRowKeys.value = []; // 切换方法时重置展开状态
            prefillDefaults();
        }
    }
}

const auth = useAuthStore();
const homeStore = useHomeStore();
// 复用离散 API（window.$message）：本项目未挂 NMessageProvider，useMessage() 会抛错
const msg = window.$message;

// ============================================================
// 接口调试：两级目录（文件分组 → 接口）/ 自定义路径，JSON data 可编辑
// ============================================================
const CUSTOM_GROUP = '__custom__';

// 第一级：文件分组 + 自定义（title 为模块中文名，renderGroupLabel 下拉两行展示用）
const groupOptions = computed(() => [
    ...docModules.value.map(m => ({ label: m.fileName, value: m.fileName, title: m.title })),
    { label: t('packet.custom'), value: CUSTOM_GROUP, title: '' },
]);

/** 第一级下拉两行展示（官方 render-option 写法）：上行文件名（key），下行模块中文名（无 title 不渲染第二行）；仅作用于下拉列表项，选中态仍走默认 label
 *  注意：render-option 的返回值整体替换选项行 div（带 onClick 的那个），必须把 node 上的
 *  事件 attrs（onClick/onMouseenter 等）透传回来，否则点击选不中 */
const renderGroupOption: SelectRenderOption = ({ node, option }) => {
    const opt = option as { label: string; title?: string };
    const lines: VNode[] = [h('div', null, opt.label)];
    if (opt.title) lines.push(h(NText, { depth: 3, tag: 'div', style: { fontSize: '12px' } }, { default: () => opt.title }));
    return h('div', { ...(node.props as Record<string, unknown>), style: { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'center', paddingTop: '4px', paddingBottom: '4px' } }, lines);
};

const selectedGroup = ref(docModules.value[0]?.fileName ?? CUSTOM_GROUP);

// 第二级：当前分组的接口（从 MIOT_DOCS 派生，自定义组 → 路径输入框）
const currentEndpoints = computed(() =>
    docModules.value.find(m => m.fileName === selectedGroup.value)?.modules ?? [],
);
const endpointOptions = computed(() =>
    currentEndpoints.value.map(fn => ({ label: fn.title, value: fn.name })),
);
const isCustom = computed(() => selectedGroup.value === CUSTOM_GROUP);

/** 选中的方法名（同一端点多方法共用时以 name 区分，避免 select 重复 key） */
const selectedFn = ref(currentEndpoints.value[0]?.name ?? '');
const selectedShow = ref(false);
const customPath = ref('/');
const dataText = ref('{}');
const encMethod = ref<'aes' | 'rc4'>('aes');
const sending = ref(false);
const resultText = ref('');
/** 结果区复制成功状态（3s 后复位，按钮文案随之切换） */
const copied = ref(false);
const ok = ref<boolean | null>(null);
const elapsedMs = ref<number | null>(null);

// 当前选中接口（参数表数据源，按方法名查找）
const selectedEndpoint = computed(() =>
    currentEndpoints.value.find(fn => fn.name === selectedFn.value) ?? null,
);

// 选中接口的参数说明（来自 JSDoc @param，仅业务参数）
const selectedParams = computed(() => selectedEndpoint.value?.params ?? []);

/** 注释里的默认值文本 → JSON 值（失败回退字符串） */
function parseDefault(raw: string): unknown {
    try { return JSON.parse(raw); } catch { /* fallthrough */ }
    try { return JSON.parse(raw.replace(/'/g, '"')); } catch { /* fallthrough */ }
    return raw;
}

/** 预填时特殊字段的动态默认值：home_id → 当前家庭；owner_uid / owner_id / home_owner → 当前登录用户 */
function dynamicDefault(name: string): unknown {
    if (name === 'home_id') return Number(homeStore.currentHomeId) ?? '';
    if (name === 'owner_uid' || name === 'owner_id' || name === 'home_owner') return getMiotClient().userId;
    return undefined;
}

/** 选中接口 → 把默认值预填进请求 data JSON（动态默认值 > 注释静态默认值 > ''） */
function prefillDefaults() {
    const endpoint = selectedEndpoint.value;
    if (!endpoint?.params?.length) { dataText.value = '{}'; return; }
    const obj: Record<string, unknown> = {};
    for (const p of endpoint.params) {
        const dyn = dynamicDefault(p.name);
        obj[p.name] = dyn !== undefined ? dyn : (p.default ? parseDefault(p.default) : '');
    }
    dataText.value = JSON.stringify(obj, null, 4);
}

/** 复制结果 JSON：成功后按钮显示“已复制”，3s 后复位 */
function onCopyResult() {
    if (copied.value) return; // 复制成功展示中，忽略重复点击
    copyText(resultText.value, t('packet.copied')).then((ok) => {
        if (!ok) return;
        copied.value = true;
        setTimeout(() => { copied.value = false; }, 3000);
    });
}

/** 切换接口 / 分组：清空上次请求的结果区（返回数据 + 状态标记） */
function resetResult() {
    resultText.value = '';
    ok.value = null;
    elapsedMs.value = null;
    copied.value = false;
}

function onGroupChange(group: string) {
    selectedGroup.value = group;
    resetResult();
    if (group !== CUSTOM_GROUP) {
        selectedFn.value = currentEndpoints.value[0]?.name ?? '';
        prefillDefaults();
    } else {
        dataText.value = '{}';
    }
}

function onEndpointChange(name: string) {
    selectedFn.value = name;
    resetResult();
    prefillDefaults();
}

function currentData(): unknown {
    try {
        return JSON.parse(dataText.value || '{}');
    } catch (e) {
        throw new Error('data 不是合法 JSON：' + (e as Error).message);
    }
}

async function sendRequest() {
    if (!auth.isLoggedIn) { auth.requestLogin(); return; }
    sending.value = true;
    resultText.value = '';
    ok.value = null;
    const t0 = performance.now();
    try {
        // 优先走 client 封装方法（getMiotClient().homeroom.addHome(...)），无封装则原始直发；
        // 自定义组 selectedEndpoint 为 null，用 customPath 作为直发路径
        const json = (await resolveApiCall(selectedEndpoint.value, currentData(), isCustom.value ? customPath.value.trim() : '')) as { code?: number; result?: unknown };
        elapsedMs.value = Math.round(performance.now() - t0);
        ok.value = (json.code ?? 0) === 0;
        resultText.value = JSON.stringify(json, null, 4);
    } catch (e) {
        elapsedMs.value = Math.round(performance.now() - t0);
        ok.value = false;
        const err = e as { resp?: unknown; content?: unknown; message?: string };
        resultText.value = err.content ? JSON.stringify(err.content, null, 4) : err.message ?? String(e);
    } finally {
        sending.value = false;
    }
}

// ============================================================
// 抓包解密：请求内容 + 返回内容，自动识别 RC4 / AES
// ============================================================
const tab = ref('send');
const requestText = ref('');
const responseText = ref('');
const decrypting = ref(false);
const detectedEnc = ref<'rc4' | 'aes' | null>(null);
const requestEntries = ref<Array<{ key: string; value: string }>>([]);
const requestDataText = ref('');
const requestDataJson = computed<unknown | null>(() => {
    if (!requestDataText.value) return null;
    try { return JSON.parse(requestDataText.value); } catch { return null; }
});
const responseDataText = ref('');

function fillSsecurity() {
    // 降级源：authStore session.credential（未登录时为空）
    capturedSsecurity.value = String((auth.credential as { ssecurity?: string }).ssecurity ?? '');
}

/**
 * ssecurity 初始化（页面刷新时执行）：
 *   1) .env.local 配置了 VITE_DEBUG_SSECURITY → 直接读取；
 *   2) 未配置 → 降级取 authStore session.credential.ssecurity；
 *   3) 未登录 → 留空（decryptCaptured 时再兜底取 session）。
 */
const capturedSsecurity = ref('');
console.log(import.meta.env)
if (import.meta.env.VITE_DEBUG_SSECURITY) {
    capturedSsecurity.value = String(import.meta.env.VITE_DEBUG_SSECURITY);
} else {
    fillSsecurity();
}

function parseFormParams(raw: string): Record<string, string> {
    const text = raw.trim();
    if (!text) return {};
    if (text.startsWith('{')) return JSON.parse(text) as Record<string, string>;
    const params: Record<string, string> = {};
    for (const [k, v] of new URLSearchParams(text)) params[k] = v;
    return params;
}

/** 从请求参数自动识别加密方式：有 aes_hash__ → AES，否则 RC4 */
function detectEnc(params: Record<string, string>): 'rc4' | 'aes' {
    return params['aes_hash__'] ? 'aes' : 'rc4';
}

/** 由请求参数构造解密上下文（密钥派生自 ssecurity + _nonce） */
function buildCtx(params: Record<string, string>, ssecurity: string): DecryptContext {
    const sn = signNonce(ssecurity, params['_nonce']);
    return detectedEnc.value === 'aes'
        ? { enc: 'aes', key: sn, iv: params['aes_hash__'] ?? '' }
        : { enc: 'rc4', sn };
}

async function decryptCaptured() {
    if (!auth.isLoggedIn) { auth.requestLogin(); return; }
    decrypting.value = true;
    requestEntries.value = [];
    requestDataText.value = '';
    responseDataText.value = '';
    detectedEnc.value = null;
    try {
        const hasRequest = !!requestText.value.trim();
        const hasResponse = !!responseText.value.trim();
        if (!hasRequest && !hasResponse) throw new Error('请至少填写请求内容或返回内容');

        // 请求解密：需要从请求 body 中提取 _nonce 派生密钥；只填请求时仅解密请求
        if (hasRequest) {
            const params = parseFormParams(requestText.value);
            if (!params._nonce) throw new Error('请求内容中未解析到 _nonce，请确认粘贴的是完整请求 body');
            const ssecurity = capturedSsecurity.value || String((auth.credential as { ssecurity?: string }).ssecurity ?? '');
            if (!ssecurity) throw new Error('缺少 ssecurity（请先登录，或手动粘贴）');

            detectedEnc.value = detectEnc(params);
            const out = await decryptMiotParams(params, ssecurity);
            if (!(out.data !== undefined)) out.data = '';
            requestEntries.value = Object.entries(out).map(([key, value]) => ({ key, value }));
            requestDataText.value = out.data ?? '';
        }

        // 返回解密：密钥与请求同源（sn = signNonce(ssecurity, _nonce)）；仅填返回时无法派生密钥，提示用户
        if (hasResponse) {
            if (!hasRequest) {
                msg.warning(t('packet.responseNeedRequest'));
                decrypting.value = false;
                return;
            }
            const params = parseFormParams(requestText.value);
            const ssecurity = capturedSsecurity.value || String((auth.credential as { ssecurity?: string }).ssecurity ?? '');
            const ctx = buildCtx(params, ssecurity);
            const content = await parseMiotContent<unknown>(responseText.value.trim(), ctx);
            responseDataText.value = typeof content === 'string' ? content : JSON.stringify(content, null, 4);
        }
        msg.success(t('packet.decryptOk'));
    } catch (e) {
        msg.error(e instanceof Error ? e.message : String(e));
    } finally {
        decrypting.value = false;
    }
}

// 登录守卫提示
const notLoggedIn = computed(() => !auth.isLoggedIn);

/** 默认选中第一个模块的第一个方法（必须放在所有声明之后，避免 TDZ） */
if (docModules.value.length) {
    activeFn.value = docModules.value[0]!.modules[0] ?? null;
    prefillDefaults(); // 初始选中即预填默认参数
}
</script>