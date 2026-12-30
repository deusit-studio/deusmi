<template>
    <!-- 全局 user-select: none，调试页需开放文本选择 -->
    <div class="p-6 pb-0 space-y-4 pkt-selectable">
        <div class="flex items-center justify-between mb-3">
            <h1 class="text-xl font-semibold">{{ t('packet.title') }}</h1>
            <NTag v-if="notLoggedIn || 1" size="small" type="warning">{{ t('packet.loginFirst') }}</NTag>
        </div>

        <NTabs v-model:value="tab" type="line" animated pane-style="--n-pane-padding-top: 0px;" pane-wrapper-class="pt-3" pane-class="h-[calc(100vh-12.75rem)] overflow-auto">
            <!-- ================= 基础信息定义 ================= -->
            <NTabPane name="spec" :tab="t('packet.tabSpec')" >
                <div class="h-[calc(100vh-200px)] overflow-auto space-y-6">
                    <NCard size="small" title="MIoT-Spec 功能定义规范介绍" :bordered="true">
                        <div class="text-sm leading-7 text-gray-600 dark:text-gray-400">
                            <p>MIoT-Spec（Smart Home Specification，小米 IoT 平台功能定义规范）是产品接入小米 IoT 平台时的功能合同：一份 JSON 描述一个产品「能做什么」，平台围绕它生成控制面板、自动化能力、网关配置与自动化测试用例。</p>
                            <p>Spec 以 <code>spec_version</code> 为版本号管理。新增属性 / 方法 / 事件时递增版本，平台据此区分设备能力演进（设备上报 fw_iid / spec_version，云端据此做能力协商与降级）。</p>
                            <p>一份 Spec JSON 由四部分组成：</p>
                            <ul class="list-disc pl-6">
                                <li><b>model</b>：产品基本信息（product_id、产品名、厂商、能力模板归属等）；</li>
                                <li><b>props</b>：属性列表——产品可读 / 可写的状态（开关、温度、电量…），也是自动化条件的数据源；</li>
                                <li><b>actions</b>：方法列表——设备可执行的命令（开机、复位、召唤…）；</li>
                                <li><b>events</b>：事件列表——设备主动上报的通知（告警、耗材不足…）。</li>
                            </ul>
                        </div>
                    </NCard>

                    <NCard size="small" title="RPC 命令与 MIoT Spec 映射关系" :bordered="true">
                        <div class="text-sm leading-7 text-gray-600 dark:text-gray-400 mb-3">
                            云端下发命令时，RPC 方法名与 Spec 定义的元素一一对应；上行 / 下行数据统一走 <code>data</code> 字段（JSON 字符串序列化，键为 <code>did</code> / <code>prop</code> / <code>action</code> / <code>arguments</code>）。
                        </div>
                        <table class="w-full text-sm border-collapse">
                            <thead>
                                <tr class="bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-300">
                                    <th class="border border-gray-200 dark:border-gray-700 px-3 py-1.5 text-left">Spec 元素</th>
                                    <th class="border border-gray-200 dark:border-gray-700 px-3 py-1.5 text-left">RPC 方法</th>
                                    <th class="border border-gray-200 dark:border-gray-700 px-3 py-1.5 text-left">方向</th>
                                    <th class="border border-gray-200 dark:border-gray-700 px-3 py-1.5 text-left">data 关键字段</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr>
                                    <td class="border border-gray-200 dark:border-gray-700 px-3 py-1.5">属性 prop（读）</td>
                                    <td class="border border-gray-200 dark:border-gray-700 px-3 py-1.5"><code>get_prop</code></td>
                                    <td class="border border-gray-200 dark:border-gray-700 px-3 py-1.5">云 → 设备</td>
                                    <td class="border border-gray-200 dark:border-gray-700 px-3 py-1.5">did, prop[]</td>
                                </tr>
                                <tr>
                                    <td class="border border-gray-200 dark:border-gray-700 px-3 py-1.5">属性 prop（写）</td>
                                    <td class="border border-gray-200 dark:border-gray-700 px-3 py-1.5"><code>set_prop</code></td>
                                    <td class="border border-gray-200 dark:border-gray-700 px-3 py-1.5">云 → 设备</td>
                                    <td class="border border-gray-200 dark:border-gray-700 px-3 py-1.5">did, prop[]（新值）</td>
                                </tr>
                                <tr>
                                    <td class="border border-gray-200 dark:border-gray-700 px-3 py-1.5">方法 action</td>
                                    <td class="border border-gray-200 dark:border-gray-700 px-3 py-1.5"><code>action</code></td>
                                    <td class="border border-gray-200 dark:border-gray-700 px-3 py-1.5">云 → 设备</td>
                                    <td class="border border-gray-200 dark:border-gray-700 px-3 py-1.5">did, action, in[]</td>
                                </tr>
                                <tr>
                                    <td class="border border-gray-200 dark:border-gray-700 px-3 py-1.5">事件 event</td>
                                    <td class="border border-gray-200 dark:border-gray-700 px-3 py-1.5">事件推送（无上行 RPC）</td>
                                    <td class="border border-gray-200 dark:border-gray-700 px-3 py-1.5">设备 → 云</td>
                                    <td class="border border-gray-200 dark:border-gray-700 px-3 py-1.5">id, arguments[]</td>
                                </tr>
                            </tbody>
                        </table>
                    </NCard>

                    <NCard size="small" title="规范详细设计" :bordered="true">
                        <div class="text-sm leading-7 text-gray-600 dark:text-gray-400 space-y-4">
                            <div>
                                <h4 class="font-semibold mb-1">model —— 产品信息</h4>
                                <p>包含 <code>product_id</code>、产品名称、厂商、能力模板（model 类别）归属。平台按 model 匹配品类自动化测试用例与 UI 模板。</p>
                            </div>
                            <div>
                                <h4 class="font-semibold mb-1">props[] —— 属性</h4>
                                <p>每个属性由 <code>did</code>（平台分配，全局唯一）、<code>name</code>、<code>description</code>、<code>type</code>（bool / int / float / string / enum / raw 等基础类型）、<code>access</code>（read / write / readwrite）组成；数值型属性可带 <code>format</code>、<code>unit</code>、<code>range</code>（min/max/step），枚举类型带 <code>enum</code> 取值列表。属性是自动化条件判断与面板数据绑定的基础。</p>
                            </div>
                            <div>
                                <h4 class="font-semibold mb-1">actions[] —— 方法</h4>
                                <p>每个方法声明 <code>name</code>、说明、<code>in[]</code> 输入参数与 <code>out[]</code> 输出参数；调用时 <code>in</code> 序列化进 <code>data</code>，执行结果经 <code>result</code> 或 <code>prop</code> 回传。方法参数与属性共用同一套命名与类型规范。</p>
                            </div>
                            <div>
                                <h4 class="font-semibold mb-1">events[] —— 事件</h4>
                                <p>每个事件声明 <code>name</code>、说明与 <code>arguments[]</code>（属性名 + 类型），设备触发时以 <code>id</code>（事件标识）+ <code>arguments</code> 上报，云端转推给订阅的应用与自动化。事件无需设备响应。</p>
                            </div>
                            <div>
                                <h4 class="font-semibold mb-1">命名与序列化约定</h4>
                                <p>属性 <code>did</code>、方法 / 事件名在同一款设备内唯一；上行下行数据统一 JSON 序列化为字符串后放入请求体的 <code>data</code> 字段（本页面「接口调试」的发起点）。</p>
                            </div>
                        </div>
                    </NCard>
                </div>
            </NTabPane>

            <!-- ================= 接口调试 ================= -->
            <NTabPane name="send" :tab="t('packet.tabSend')" >
                <NScrollbar class="h-full">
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
                                    <div class="whitespace-pre-wrap text-sm" v-if="selectedEndpoint?.content">{{ selectedEndpoint?.content }}</div>
                                </NAlert>
                                <!-- 参数表：按 @param 组渲染，单组一张 NCard 表，多组多张卡片表 -->
                                <div v-if="selectedEndpoint?.param?.length" class="space-y-4">
                                    <NCard v-for="(group, gi) in selectedEndpoint.param" :key="gi" size="small" content-style="padding: 0;" header-style="padding: 8px;">
                                        <template #header>
                                            <div class="flex items-center gap-2">{{ group.title }}
                                                <span class="text-xs text-gray-400">{{ group.type || '' }}</span>
                                                <n-tag size="small" :bordered="false" type="error" v-if="group.required">必填</n-tag>
                                                <n-tag size="small" :bordered="false" v-else>可选</n-tag>
                                            </div>
                                        </template>
                                        <NDataTable :columns="paramColumns" :data="group.fields" :bordered="false" size="small" />
                                    </NCard>
                                </div>
                                <!-- 请求数据：多参数组 → NSplit 分栏（每组一个 JSON 输入）；单组/无组 → 单输入 -->
                                <template v-if="debugGroups.length > 1">
                                    <NSplit direction="horizontal" :max="0.75" :min="0.25">
                                        <!-- pane 1：第一组 -->
                                        <template #1>
                                            <div class="p-2">
                                                <div class="mb-1 text-xs font-semibold">{{ debugGroups[0].title }}</div>
                                                <NInput v-model:value="groupDataTexts[0]" type="textarea" :autosize="{ minRows: 8, maxRows: 20 }" placeholder='{"fetch_cariot": true}' />
                                            </div>
                                        </template>
                                        <!-- pane 2：其余组（堆叠，各带标签 + JSON 输入） -->
                                        <template #2>
                                            <div class="space-y-3 p-2">
                                                <div v-for="(group, gi) in debugGroups.slice(1)" :key="gi">
                                                    <div class="mb-1 text-xs font-semibold">{{ group.title }}</div>
                                                    <NInput v-model:value="groupDataTexts[gi + 1]" type="textarea" :autosize="{ minRows: 8, maxRows: 20 }" placeholder='{"cache": true}' />
                                                </div>
                                                <hr v-if="debugGroups.length > 2" class="border-gray-200 dark:border-gray-700" />
                                            </div>
                                        </template>
                                    </NSplit>
                                </template>
                                <template v-else>
                                    <div class="mb-1 text-xs text-gray-400">{{ t('packet.dataLabel') }}</div>
                                    <NInput v-model:value="dataText" type="textarea" :autosize="{ minRows: 4, maxRows: 8 }" placeholder='{"home_id": 0}' />
                                </template>
                                <div class="flex items-center gap-4">
                                    <NRadioGroup v-model:value="encMethod" size="small">
                                        <NRadioButton value="aes">{{ t('packet.encAes') }}</NRadioButton>
                                        <NRadioButton value="rc4">{{ t('packet.encRc4') }}</NRadioButton>
                                    </NRadioGroup>
                                    <NButton type="primary" :loading="sending" @click="sendRequest" size="small">{{ t('packet.send') }}</NButton>
                                </div>
                            </div>
                        </NCard>
                        <NCard v-if="resultText" size="small" class="mt-3 max-h-80" contentScrollable segmented>
                            <template #header>
                                <div class="flex items-center gap-2">
                                    <NTag :type="ok ? 'success' : 'error'" size="small">{{ ok ? t('packet.ok') : t('packet.fail') }}</NTag>
                                    <span class="text-xs text-gray-400">{{ elapsedMs != null ? t('packet.elapsed', { ms: elapsedMs }) : '' }}</span>
                                </div>
                            </template>
                            <template #header-extra>
                                <NButton :color="themeStore.currentColor" :class="{ 'pkt-copied': copied }" text @click="onCopyResult">{{ copied ? t('packet.copied') : t('packet.copyJson') }}</NButton>
                            </template>
                            <JsonViewer :raw="resultText" :expandDepth="2" :copyable="false" />
                        </NCard>
                        <NBackTop :bottom="50"/>
                        <template #description>
                            {{ t('common.loading') }}
                        </template>
                    </NSpin>
                </NScrollbar>
            </NTabPane>

            <!-- ================= API 文档 ================= -->
            <NTabPane name="docs" :tab="t('packet.tabDocs')">
                <div class="flex gap-4 h-full">
                    <!-- 左侧：模块 → 方法 -->
                    <div class="w-56 shrink-0 border-r border-gray-200 dark:border-gray-700 select-none">
                        <NScrollbar class="h-full" contentClass="pr-3">
                            <div v-for="mod in docModules" :key="mod.fileName" class="mb-1">
                                <div class="px-2 py-1.5 cursor-pointer rounded hover:bg-gray-100 dark:hover:bg-gray-700" :class="{ 'bg-gray-100 dark:bg-gray-700': openModule === mod.fileName }" @click="toggleModule(mod.fileName)">
                                    <div class="flex items-center gap-1 text-sm font-medium">
                                        <span class="i-line-md:chevron-right text-xs transition-transform" :class="{ 'rotate-90': openModule === mod.fileName }"></span>
                                        <span>{{ mod.fileName }}</span>
                                    </div>
                                    <div class="mt-0.5 text-xs text-gray-400 dark:text-gray-500">{{ mod.title }}</div>
                                </div>
                                <div class="ml-5 mt-0.5 grid grid-rows-[0fr] transition-[grid-template-rows] duration-300" :class="openModule === mod.fileName ? 'grid-rows-[1fr]' : ''">
                                    <div class="min-h-0 overflow-hidden border-l border-gray-200 dark:border-gray-700">
                                        <div v-for="fn in mod.modules" :key="fn.name" class="px-2 py-1 text-xs cursor-pointer truncate rounded hover:bg-gray-100 dark:hover:bg-gray-700 transition duration-150" :class="activeFn?.name === fn.name ? 'font-medium text-[var(--primary)]' : ''" @click="selectDocFn(mod, fn)">{{ fn.title }}</div>
                                    </div>
                                </div>
                            </div>
                        </NScrollbar>
                    </div>
                    <!-- 右侧：方法详情 -->
                    <div class="flex-1 overflow-auto animate-[slideUpShort_0.3s_ease-out]" v-if="activeFn" :key="activeFn.name">
                        <NScrollbar class="h-full" contentClass="pr-4 space-y-2">
                            <div class="flex items-center gap-2">
                                <h3 class="text-lg font-semibold">{{ activeFn.title }}</h3>
                                <NTag size="small" round>{{ activeFn.name }}</NTag>
                            </div>
                            <div class="flex items-center" v-if="activeFn.endpoint">
                                <span class="text-xs text-gray-400">端点</span>
                                <code class="ml-2 rounded bg-gray-100 px-2 overflow-hidden text-sm dark:bg-gray-800">{{ activeFn.endpoint }}</code>
                            </div>
                            <p v-if="activeFn.description" class="whitespace-pre-line text-sm text-gray-600 dark:text-gray-400">{{ activeFn.description }}</p>
                            <p class="whitespace-pre-wrap text-sm text-gray-600 dark:text-gray-400">{{ activeFn.content }}</p>
                            <!-- 参数表：按 @param 组渲染，单组一张 NCard 表，多组多张卡片表 -->
                            <div v-if="activeFn.param?.length" class="space-y-4">
                                <NCard v-for="(group, gi) in activeFn.param" :key="gi" size="small" content-style="padding: 0;" header-style="padding: 8px;">
                                    <template #header>
                                        {{ group.title }}
                                        <span class="text-xs text-gray-400">{{ group.type || '' }} {{ group.required ? '必填' : '可选' }}</span>
                                    </template>
                                    <NDataTable :columns="docParamColumns" :data="group.fields" :bordered="false" size="small" />
                                </NCard>
                            </div>
                            <div class="flex items-center" v-if="activeFn.returns.title">
                                <span class="text-xs text-gray-400">返回</span>
                                <code class="ml-2 rounded bg-gray-100 px-2 text-sm dark:bg-gray-800">{{ activeFn.returns.title }}</code>
                                <span class="text-xs text-gray-400 ml-2">{{ activeFn.returns.description }}</span>
                            </div>
                            <!-- 返回字段详情（嵌套对象可展开下钻） -->
                            <div v-if="activeFn.returns.fields.length" class="space-y-1">
                                <div class="text-xs text-gray-400" v-if="activeFn.returns.type">字段 {{ activeFn.returns.type }}</div>
                                <NDataTable :columns="typeFieldColumns" :data="activeFieldTree" :bordered="false" :expanded-row-keys="expandedRowKeys" :expanded-row-render="typeExpandedRowRender" :row-props="typeRowProps" size="small" />
                            </div>
                            <NBackTop :bottom="50"/>
                        </NScrollbar>
                    </div>
                </div>
            </NTabPane>

            <!-- ================= 抓包解密 ================= -->
            <NTabPane name="decrypt" :tab="t('packet.tabDecrypt')">
                <NCard size="small">
                    <div class="space-y-3">
                        <n-highlight text="手动抓包 /pass/serviceLogin?_json=true[&appName=com.xiaomi.smarthome]&sid=mijia&_locale=zh_CN 返回内容中截取（sid取值mijia或xiaomiio）" :patterns="['mijia', 'xiaomiio']" />
                        <div class="text-sm text-gray-400">抓包教程：https://iot.mi.com/v2/new/doc/plugin/checklist/packet-capture</div>
                        <div class="flex items-end gap-2">
                            <div class="flex-1">
                                <div class="mb-1 text-xs text-gray-400">{{ t('packet.ssecurityLabel') }}</div>
                                <NInput v-model:value="capturedSsecurity" placeholder="ssecurity（登录后自动填充）" />
                            </div>
                            <NButton secondary @click="fillSsecurity">{{ t('packet.fillSsecurity') }}</NButton>
                            <NButton type="primary" :loading="decrypting" @click="decryptCaptured">{{ t('packet.decrypt') }}</NButton>
                        </div>
                        <div>
                            <div class="mb-1 text-xs text-gray-400">{{ t('packet.requestLabel') }}</div>
                            <NInput v-model:value="requestText" type="textarea" :autosize="{ minRows: 3, maxRows: 5 }" :placeholder="t('packet.requestPlaceholder')" />
                        </div>
                        <div>
                            <div class="mb-1 text-xs text-gray-400">{{ t('packet.responseLabel') }}</div>
                            <NInput v-model:value="responseText" type="textarea" :autosize="{ minRows: 5, maxRows: 8 }" :placeholder="t('packet.responsePlaceholder')" />
                        </div>
                        <div v-if="detectedEnc" class="text-xs text-gray-400">
                            {{ t('packet.detectedEnc') }}：<NTag size="tiny" :type="detectedEnc === 'aes' ? 'info' : 'default'">
                                {{ detectedEnc.toUpperCase() }}</NTag>
                        </div>
                    </div>
                </NCard>

                <!-- 请求解密结果 -->
                <NCard v-if="requestEntries.length" size="small" class="mt-3">
                    <template #header>{{ t('packet.requestResult') }}</template>
                    <div v-for="entry in requestEntries" :key="entry.key" class="mb-3 last:mb-0">
                        <JsonViewer :raw="entry.value" :expand-depth="2" v-if="entry.key == 'data'" />
                    </div>
                </NCard>

                <!-- 返回解密结果 -->
                <NCard v-if="responseDataText" size="small" class="mt-3">
                    <template #header>{{ t('packet.responseResult') }}</template>
                    <JsonViewer :raw="responseDataText" :expand-depth="2" />
                </NCard>
            </NTabPane>
        </NTabs>
    </div>
</template>
<script setup lang="ts">
import { ref, computed, h } from 'vue';
import { NButton, NCard, NInput, NSelect, NRadioGroup, NRadioButton, NTabs, NTabPane, NSpin, NTag, NDataTable, NAlert, NText, NScrollbar, NSplit, type SelectRenderOption } from 'naive-ui';
import JsonViewer from '../components/common/JsonViewer.vue';
import { useI18n } from '../composables/useI18n';
import { useAuthStore } from '../stores/modules/auth.ts';
import { useHomeStore } from '../stores/modules/home.ts';
import { useThemeStore } from '../stores/modules/theme.ts';
import { miotPost, getMiotClient, decryptMiotParams, parseMiotContent, signNonce, type DecryptContext, type MiotResult, type HttpResponse } from '@deusmi/miot';
import { MIOT_DOCS, type MiotDocEntry, type MiotDocModule, type MiotDocTypeField, type MiotDocParam } from 'virtual:miot-docs';
import { copyText } from '../utils/tools';
console.log(MIOT_DOCS)
/** 文档数据：两级（API_MODULES 排序，未知模块沉底） */
const API_MODULES = [
    'miotspec', 'device', 'homeroom', 'home', 'family', 'home', 'smh', 'scene',
    'auth', 'user', 'camera', 'share', 'product', 'group',
    'thirdcloud', 'notification', 'message', 'voicectrl', 'bluetoothmesh',
];
/** 合并多组 JSON 文本为单个对象（后组同名覆盖前组；解析失败抛中文错误） */
function mergeTexts(texts: string[]): unknown {
    const obj: Record<string, unknown> = {};
    for (const text of texts) {
        try {
            Object.assign(obj, JSON.parse(text || '{}'));
        } catch (e) {
            throw new Error('data 不是合法 JSON：' + (e as Error).message);
        }
    }
    return obj;
}

/**
 * 调试请求路由：选中方法在 client 上有封装 → 调用 getMiotClient().<module>.<name>(params, options)
 *（走封装方法：自带参数校验/缓存/降级逻辑）；否则回退原始 miotPost 直发。
 * 模块清单与文档侧共用 API_MODULES（client 子模块与文档模块一一对应）。
 * 按组结构拆分（不再按键名猜控制选项）：key='options' 的组 → 第二参（控制选项），其余组合并 → 第一参（业务参数）。
 * @param texts - 各参数组的 JSON 文本（与 entry.param 顺序对齐；单组/自定义时 texts=[dataText]）
 * @param fallbackPath - 自定义路径组（selectedEndpoint 为 null 时）直发用的路径
 */
function resolveApiCall(entry: MiotDocEntry | null, texts: string[], fallbackPath = ''): Promise<unknown> {
    if (entry && API_MODULES.includes(entry.module)) {
        const mod = (getMiotClient() as unknown as Record<string, Record<string, unknown>>)[entry.module];
        const fn = mod?.[entry.name] as ((d: unknown, o?: unknown) => Promise<unknown>) | undefined;
        if (typeof fn === 'function') {
            const groups = entry.param ?? [];
            const optsIdx = groups.findIndex((g) => g.key === 'options');
            const paramsTexts = groups.map((_, i) => i).filter((i) => i !== optsIdx).map((i) => texts[i] ?? '{}');
            const optionsText = optsIdx >= 0 ? texts[optsIdx] : '';
            const params = mergeTexts(paramsTexts);
            const options = optionsText ? JSON.parse(optionsText) : undefined;
            return options ? fn(params, options) : fn(params);
        }
    }
    const path = entry?.endpoint ?? fallbackPath;
    return miotPost(path, mergeTexts(texts), { enc: encMethod.value, cache: false, dedupe: false });
}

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

/** 当前选中方法 */
const activeFn = ref<MiotDocEntry | null>(null);

/** 左侧菜单当前展开的模块（null = 全部收起） */
const openModule = ref<string | null>(null);

/** 展开 / 收起模块（组头点击） */
function toggleModule(fileName: string) {
    openModule.value = openModule.value === fileName ? null : fileName;
}

/** 选中方法：定位到所属模块并展开，重置返回字段展开状态并预填默认参数 */
function selectDocFn(mod: MiotDocModule, fn: MiotDocEntry) {
    openModule.value = mod.fileName;
    activeFn.value = fn;
    expandedRowKeys.value = [];
    prefillDefaults();
}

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
        minWidth: 120,
        render: (row: MiotDocTypeField) =>
            row.pseudo
                ? h(NTag, { size: 'small', bordered: false }, { default: () => row.name })
                : (row.name || '-'),
    },
    { title: t('packet.fieldType'), key: 'type', minWidth: 120 },
    { title: t('packet.fieldDesc'), key: 'desc', minWidth: 240 },
];

/** 为返回字段树生成唯一路径 key（防嵌套同名冲突） */
function buildFieldKeys(fields: MiotDocTypeField[], prefix = ''): (MiotDocTypeField & { key: string })[] {
    return fields.map((f) => {
        const key = prefix ? `${prefix}.${f.name}` : f.name;
        return { ...f, key, children: buildFieldKeys(f.children ?? [], key) };
    });
}

/** 当前方法的返回字段树（带唯一 key） */
const activeFieldTree = computed(() => buildFieldKeys(activeFn.value?.returns.fields ?? []));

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

const auth = useAuthStore();
const homeStore = useHomeStore();
const themeStore = useThemeStore();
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
/** 请求数据按参数组分栏输入（多组时 NSplit 各 pane；索引与 param 组对齐） */
const groupDataTexts = ref<string[]>([]);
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

/** 调试页参数组（NSplit 数据输入分栏用；selectedEndpoint 为 null 时空数组，模板收窄安全） */
const debugGroups = computed(() => selectedEndpoint.value?.param ?? []);

// 选中接口的参数说明（来自 JSDoc @param，仅业务参数）

/** 注释里的默认值文本 → JSON 值（失败回退字符串） */
function parseDefault(raw: string): unknown {
    try { return JSON.parse(raw); } catch { /* fallthrough */ }
    try { return JSON.parse(raw.replace(/'/g, '"')); } catch { /* fallthrough */ }
    return raw;
}

/** 预填时特殊字段的动态默认值：home_id → 当前家庭；owner_uid / owner_id / home_owner → 当前登录用户 */
function dynamicDefault(p: MiotDocParam): unknown {
    if (p.name === 'home_id' || p.name === 'homeId') {
        const id = Number(homeStore.currentHomeId) ?? '';
        // 类型为数组（number[] 等）→ 单值包成数组
        return p.type.endsWith('[]') ? [id] : id;
    }
    if (p.name === 'uids' || p.name === 'uid' || p.name === 'owner_uid' || p.name === 'owner_id' || p.name === 'home_owner') return p.type.endsWith('[]') ? [getMiotClient().userId] : getMiotClient().userId;
    if (p.name === 'sid' || p.name === 'regist_by') return getMiotClient().sid;
    return undefined;
}

/** 选中接口 → 默认值预填进请求 JSON（动态默认值 > 注释静态默认值 > ''）
 *  多组：按组分栏（groupDataTexts，NSplit 各 pane 绑定）；单组/无组：dataText */
function prefillDefaults() {
    const groups = selectedEndpoint.value?.param ?? [];
    const fill = (fields: MiotDocParam[]): string => {
        const obj: Record<string, unknown> = {};
        for (const p of fields) {
            const dyn = dynamicDefault(p);
            obj[p.name] = dyn !== undefined ? dyn : (p.default ? parseDefault(p.default) : '');
        }
        return JSON.stringify(obj, null, 4);
    };
    if (groups.length > 1) {
        groupDataTexts.value = groups.map((g) => fill(g.fields));
        return;
    }
    groupDataTexts.value = [];
    dataText.value = fill(groups[0]?.fields ?? []);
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

/** 调试页各输入框的 JSON 文本（多组 → groupDataTexts 分栏；单组/自定义 → dataText 单输入） */
function currentTexts(): string[] {
    const groups = selectedEndpoint.value?.param ?? [];
    return groups.length > 1 ? groupDataTexts.value : [dataText.value];
}

async function sendRequest() {
    if (!auth.isLoggedIn) { auth.requestLogin(); return; }
    sending.value = true;
    resultText.value = '';
    ok.value = null;
    const t0 = performance.now();
    try {
        // 优先走 client 封装方法，无封装则原始直发；
        // 自定义组 selectedEndpoint 为 null，用 customPath 作为直发路径
        const json = (await resolveApiCall(selectedEndpoint.value, currentTexts(), isCustom.value ? customPath.value.trim() : '')) as MiotResult | HttpResponse;
        ok.value = (json.code ?? 200) === (selectedEndpoint.value?.isMiotRequest ? 0 : 200);
        resultText.value = JSON.stringify(json);
        elapsedMs.value = Math.round(performance.now() - t0);
    } catch (e) {
        console.log(e)
        elapsedMs.value = Math.round(performance.now() - t0);
        ok.value = false;
        const err = e as { resp?: unknown; content?: unknown; message?: string };
        resultText.value = err.content ? JSON.stringify(err.content) : err.message ?? String(e);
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
            responseDataText.value = typeof content === 'string' ? content : JSON.stringify(content);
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
    openModule.value = docModules.value[0]!.fileName; // 初始展开第一个模块
    prefillDefaults(); // 初始选中即预填默认参数
}
</script>

<style>
/* 复制成功态：颜色不变，纯 CSS 降透明度（同 JsonViewer .jv-button.copied 手法） */
.pkt-copied {
    opacity: 0.4;
    cursor: default;
}

@keyframes slideUpShort {
    from {
        opacity: 0;
        transform: translateY(1.5rem);
    }
    to {
        opacity: 1;
        transform: translateY(0);
    }
}
</style>