<template>
    <div class="p-6 space-y-4 h-full flex flex-col">
        <NAlert v-if="loadError" type="error" :bordered="false" closable @close="loadError = ''">
            {{ loadError }}
        </NAlert>

        <!-- 批量选择顶栏 -->
        <div v-if="selectMode" class="flex items-center justify-between rounded-xl border border-slate-200/70 dark:border-white/15 bg-slate-100/70 dark:bg-white/5 px-4 py-2.5">
            <span class="text-sm font-medium">{{ t('devices.selectCount', { n: selectedDids.length }) }}</span>
            <div class="flex gap-2">
                <NButton size="small" @click="exitSelect">{{ t('common.cancel') }}</NButton>
                <NButton size="small" type="primary" @click="finishSelect">{{ t('common.confirm') }}</NButton>
            </div>
        </div>

        <!-- 房间 tabs：每个 pane 内是环境条 + GridStack 网格 -->
        <NTabs v-model:value="roomTabValue" type="segment" size="small" animated class="flex-1 min-h-0">
            <NTabPane v-for="room in roomTabs" :key="room.name" :name="room.name" :tab="room.label">
                <div class="space-y-3">
                    <!-- 环境数据条（env/city 已由 home store 附加到 home 与 room，为空则整条不渲染） -->
                    <EnvCard :envInfo="roomTabValue === 'house' ? homeStore.currentHome?.env_info : homeStore.rooms.find(r => String(r.id) === roomTabValue)?.env_info" :cityInfo="roomTabValue === 'house' ? homeStore.currentHome?.city_env_info : null" />

                    <!-- GridStack 网格：仅活动 tab 渲染容器，切换时重建 grid（Vue 渲染 item + DeviceCard，gridstack init 增强） -->
                    <div v-if="roomTabValue === room.name" :ref="(el) => setGridRef(el)" class="grid-stack">
                        <div
                            v-for="d in orderedDevices"
                            :key="d.did"
                            class="grid-stack-item device-item"
                            :data-did="d.did"
                            :gs-w="sizeOf(d).w"
                            :gs-h="sizeOf(d).h"
                            :class="{ selected: selectMode && selectedDids.includes(d.did) }"
                            @contextmenu.prevent="onContextMenu($event, d)"
                        >
                            <!-- 自带 content 层：gridstack 才不会插入自己的包裹层，
                                 否则 Vue patch 与真实 DOM 不一致会报错 -->
                            <div class="grid-stack-item-content">
                                <DeviceCard
                                    :device="d"
                                    @click="deviceStore.selectDevice(d)"
                                    @update="onQuickUpdate(d.did, $event)"
                                    @live="openLive(d)"
                                    @longpress="onCardLongpress(d)"
                                />
                            </div>
                        </div>
                    </div>

                    <NSpin :show="deviceStore.list === null" class="pt-2">
                        <NEmpty :description="t('devices.empty')" size="huge" v-if="orderedDevices.length === 0 && deviceStore.list != null" />
                    </NSpin>
                </div>
            </NTabPane>
        </NTabs>

        <!-- 批量操作底栏 -->
        <div v-if="selectMode" class="flex items-center justify-around rounded-xl border border-slate-200/70 dark:border-white/15 bg-slate-100/70 dark:bg-white/5 px-2 py-2 sticky bottom-0">
            <NButton size="small" quaternary @click="batchAction('automation')">{{ t('devices.automation') }}</NButton>
            <NButton size="small" quaternary @click="batchAction('manual')">{{ t('devices.manualControl') }}</NButton>
            <NButton size="small" quaternary @click="batchAction('resize')">{{ t('devices.switchSize') }}</NButton>
            <NButton size="small" quaternary @click="batchAction('moveSettings')">{{ t('devices.moveSettings') }}</NButton>
            <NDropdown trigger="click" :options="moreOptions" @select="moreAction">
                <NButton size="small" quaternary>{{ t('devices.more') }}</NButton>
            </NDropdown>
        </div>

        <!-- 右键菜单 -->
        <NDropdown
            trigger="manual"
            :show="menuOpen"
            :x="menuX"
            :y="menuY"
            :options="moreOptions"
            placement="bottom-start"
            @select="moreAction"
        />

        <DeviceDetailModal :device="deviceStore.selectedDevice" @close="deviceStore.selectDevice(null)" @live="openLive($event)" />
        <CameraLiveModal :camera="cameraStore.liveCamera" @close="cameraStore.close()" />
    </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from 'vue';
import type { ComponentPublicInstance } from 'vue';
import { NAlert, NButton, NEmpty, NSpin, NDropdown, NTabs, NTabPane } from 'naive-ui';
import type { DeviceInfo } from '@deusmi/miot';
import EnvCard from '../components/device/EnvCard.vue';
import DeviceCard from '../components/device/DeviceCard.vue';
import DeviceDetailModal from '../components/device/DeviceDetailModal.vue';
import CameraLiveModal from '../components/device/CameraLiveModal.vue';
import { useI18n } from '../composables/useI18n';
import { useDeviceStore } from '../stores/modules/device';
import { useHomeStore } from '../stores/modules/home';
import { useAuthStore } from '../stores/modules/auth';
import { useCameraStore } from '../stores/modules/camera';

// gridstack 动态加载：未安装时卡片照常显示，仅不能拖动
type GridStackModule = typeof import('gridstack');
const gridMod = ref<GridStackModule | null>(null);

const { t } = useI18n();
const message = window.$message;
const deviceStore = useDeviceStore();
const homeStore = useHomeStore();
const auth = useAuthStore();
const cameraStore = useCameraStore();

const loadError = ref('');
let gridEl: HTMLElement | null = null;
let grid: any = null;

// ---- 房间 tabs ----
const roomTabValue = computed<string>({
    get: () => homeStore.currentRoomId == null ? 'house' : String(homeStore.currentRoomId),
    set: (val) => homeStore.setRoom(val === 'house' || val === 'unassigned' ? null : val),
});
const roomTabs = computed(() => [
    { name: 'house', label: t('devices.wholeHouse') },
    ...homeStore.rooms.map((r) => ({ name: r.id, label: r.name })),
    { name: 'unassigned', label: t('devices.unassignedRoom') },
]);

// ---- 当前 tab 设备（全屋=front_order_v2；房间=room.dids；未分配=home.dids）----
const orderedDevices = computed<DeviceInfo[]>(() => {
    const tab = roomTabValue.value;
    const list = deviceStore.list ?? [];
    if (tab === 'house') {
        const front = homeStore.frontOrder;
        if (front) return front.map((did) => list.find((d) => d.did === did)).filter((d): d is DeviceInfo => !!d);
        return deviceStore.homeDevices;
    }
    if (tab === 'unassigned') {
        const home = homeStore.currentHome;
        return (home ? home.dids.map((did) => list.find((d) => d.did === did)).filter((d): d is DeviceInfo => !!d) : list);
    }
    const room = homeStore.rooms.find((r) => r.id === tab);
    if (!room) return [];
    const byDid = new Map(list.map((d) => [d.did, d]));
    return room.dids.map((did) => byDid.get(did)).filter((d): d is DeviceInfo => !!d);
});

// ---- 卡片尺寸：小 2×1 / 中 2×2 / 大 4×2 / 摄像头 4×4 ----
type SizeKind = 'small' | 'medium' | 'large';
const sizeMap = new Map<string, { w: number; h: number }>();
const SIZE_MAP: Record<SizeKind, { w: number; h: number }> = {
    small: { w: 2, h: 1 },
    medium: { w: 2, h: 2 },
    large: { w: 4, h: 2 },
};
function sizeOf(d: DeviceInfo): { w: number; h: number } {
    const saved = sizeMap.get(d.did);
    if (saved) return saved;
    if (d.type === 'camera') return { w: 4, h: 4 };
    if (d.type === 'climate' || d.type === 'curtain' || d.type === 'vacuum') return { w: 2, h: 2 };
    return { w: 2, h: 1 };
}

// ---- 批量选择 ----
const selectMode = ref(false);
const selectedDids = ref<string[]>([]);
function enterSelect(did: string) {
    selectMode.value = true;
    selectedDids.value = [did];
}
function exitSelect() {
    selectMode.value = false;
    selectedDids.value = [];
}
function finishSelect() {
    if (selectedDids.value.length === 1) {
        const d = deviceStore.list?.find((x) => x.did === selectedDids.value[0]);
        if (d) deviceStore.selectDevice(d);
    }
    exitSelect();
}
function toggleSelect(did: string) {
    const i = selectedDids.value.indexOf(did);
    if (i >= 0) selectedDids.value.splice(i, 1);
    else selectedDids.value.push(did);
}

// ---- 长按：拖动排序 / 批量选择 ----
/** 右键菜单（与批量操作同一套菜单） */
function onContextMenu(e: MouseEvent, d: DeviceInfo) {
    contextDid = d.did;
    menuOpen.value = true;
    menuX.value = e.clientX;
    menuY.value = e.clientY;
}

function onCardLongpress(d: DeviceInfo) {
    if (selectMode.value) { toggleSelect(d.did); return; }
    if (!grid) { enterSelect(d.did); return; }
    let dragged = false;
    grid.enableMove(true);
    const onDrag = () => { dragged = true; cleanup(); persistGrid(); };
    const onUp = () => { cleanup(); if (!dragged) enterSelect(d.did); };
    const cleanup = () => {
        grid.off('dragstop');
        document.removeEventListener('pointerup', onUp);
        grid.enableMove(false);
    };
    grid.on('dragstop', onDrag);
    document.addEventListener('pointerup', onUp);
}

// ---- 右键/长按菜单 ----
const moreOptions = computed(() => [
    { label: t('devices.share'), key: 'share' },
    { label: t('devices.rename'), key: 'rename' },
    { label: t('devices.moveToTop'), key: 'top' },
    { label: t('devices.showOnHome'), key: 'home' },
    { label: t('devices.desktopShortcut'), key: 'shortcut' },
    { type: 'divider', key: 'd' },
    { label: t('common.delete'), key: 'delete', props: { style: 'color: #d03050' } },
]);
let contextDid = '';
const menuOpen = ref(false);
const menuX = ref(0);
const menuY = ref(0);

// ---- gridstack 网格 ----
const GRID_COLS = 4;
const GRID_LAYOUT_KEY = 'deusmi:device-grid-layout';

/** Vue 渲染完 item 后增量交给 gridstack（已接管的跳过） */
function syncGrid() {
    if (!grid || !gridEl) return;
    gridEl.querySelectorAll<HTMLElement>('.grid-stack-item').forEach((el) => {
        if (!(el as any).gridstackNode) grid.makeWidget(el);
    });
}

/** 拖动/调整大小后落定：存 node 布局 */
function persistGrid() {
    if (!grid) return;
    const nodes = grid.engine.nodes.map((n: any) => ({ id: n.id, x: n.x, y: n.y, w: n.w, h: n.h }));
    localStorage.setItem(`${GRID_LAYOUT_KEY}:${roomTabValue.value}`, JSON.stringify(nodes));
}

/** 恢复尺寸（位置由 grid 排版） */
function loadSavedLayout() {
    const raw = localStorage.getItem(`${GRID_LAYOUT_KEY}:${roomTabValue.value}`);
    if (!raw) return;
    try {
        const nodes = JSON.parse(raw) as { id?: string; x?: number; y?: number; w?: number; h?: number }[];
        (nodes ?? []).forEach((n) => { if (n.id && n.w != null && n.h != null) sizeMap.set(n.id, { w: n.w, h: n.h }); });
    } catch { /* 忽略 */ }
}

function destroyGrid() {
    if (grid) {
        try { grid.destroy(); } catch (e) { console.warn('[deusmi] grid.destroy failed:', e); }
    }
    grid = null;
    gridEl = null;
    mountSeq++; // 使所有 in-flight 的 mountGridstack 失效
}

let mountSeq = 0;

/** 自愈：容器还活着但 grid 缺失（或落在旧容器上）时补一次 init；DOM 稳定后自然收敛 */
function ensureGrid() {
    if (grid || !gridEl || !gridEl.isConnected) return;
    mountSeq++;
    void mountGridstack(gridEl as HTMLElement, mountSeq);
}

/** 容器挂载（活动 tab 渲染出 .grid-stack）后初始化；tab 切换时旧容器销毁会触发重建 */
function setGridRef(el: Element | ComponentPublicInstance | null) {
    gridEl = el as HTMLElement | null;
    if (!gridEl) { destroyGrid(); return; }
    mountSeq++; // 新世代：作废所有 in-flight 任务
    void mountGridstack(el as HTMLElement, mountSeq);
}

async function mountGridstack(el: HTMLElement, seq: number) {
    try {
        const mod = await import('gridstack');
        await import('gridstack/dist/gridstack.min.css');
        // 世代过期（容器已销毁/被替换）或节点已游离 → 放弃（ensureGrid 兜底活容器）
        if (seq !== mountSeq || !el.isConnected) { ensureGrid(); return; }
        gridMod.value = mod as GridStackModule;
        destroyGrid(); // 防重复 init（setGridRef 与 watch 竞态）
        gridEl = el;   // destroyGrid 会把 gridEl 清空，这里重新绑定
        // 校验与 init 之间节点仍可能被拆：再确认一次
        if (!el.isConnected) { ensureGrid(); return; }
        grid = mod.GridStack.init({
            column: GRID_COLS,
            cellHeight: 90,
            margin: 8,
            disableDrag: true,       // 长按后 enableMove(true) 才允许拖
            disableResize: false,    // 拖角 resize 常显
        }, el);
        await nextTick(syncGrid);
    } catch (e) {
        if (gridEl === el) grid = null;
        console.warn('[deusmi] gridstack 不可用，卡片仅显示不可拖动:', e);
    }
}

// ---- 批量操作 ----
function batchAction(kind: 'automation' | 'manual' | 'resize' | 'moveSettings') {
    if (selectedDids.value.length === 0) return;
    if (kind === 'automation') {
        message.info(t('devices.automationTodo', { n: selectedDids.value.length }));
    } else if (kind === 'manual') {
        if (selectedDids.value.length === 1) {
            const d = deviceStore.list?.find((x) => x.did === selectedDids.value[0]);
            if (d) deviceStore.selectDevice(d);
        }
        exitSelect();
    } else if (kind === 'resize') {
        selectedDids.value.forEach((did) => {
            const cur = sizeMap.get(did);
            const kindOf = (s?: { w: number; h: number }): SizeKind =>
                s?.h === 1 ? 'small' : s?.w === 4 ? 'large' : 'medium';
            setCardSize(did, kindOf(cur) === 'large' ? 'small' : kindOf(cur) === 'medium' ? 'large' : 'medium');
        });
    } else if (kind === 'moveSettings') {
        message.info(t('devices.moveSettingsTodo'));
    }
}
function moreAction(key: string) {
    menuOpen.value = false;
    const did = contextDid || selectedDids.value[0];
    if (!did) return;
    if (key === 'share') message.info(t('devices.share'));
    else if (key === 'rename') {
        const d = deviceStore.list?.find((x) => x.did === did);
        const name = window.prompt(t('devices.newName'), d?.name ?? '');
        if (name && name.trim()) deviceStore.renameDevice(did, name.trim()).catch((e) => message.error(String(e)));
    } else if (key === 'top') {
        grid?.move(didToEl(did), 0, 0);
    } else if (key === 'home') message.info(t('devices.showOnHome'));
    else if (key === 'shortcut') message.info(t('devices.desktopShortcut'));
    else if (key === 'delete') {
        deviceStore.removeDevice(did);
        message.success(t('devices.deleted'));
    }
    exitSelect();
}

function didToEl(did: string): HTMLElement | null {
    return gridEl?.querySelector(`.grid-stack-item[data-did="${did}"]`) ?? null;
}
function setCardSize(did: string, kind: SizeKind) {
    sizeMap.set(did, SIZE_MAP[kind]);
    nextTick(() => {
        if (grid) {
            const el = didToEl(did);
            if (el) grid.update(el, SIZE_MAP[kind]);
        }
        persistGrid();
    });
}

// ---- 其他 ----
function onQuickUpdate(id: string, patch: Record<string, number | boolean | string>) {
    deviceStore.updateDeviceState(id, patch).catch((e) => {
        message.error(e instanceof Error ? e.message : String(e));
    });
}
function openLive(d: DeviceInfo) {
    cameraStore.open(d);
}

onMounted(() => {
    if (!auth.isLoggedIn) return;
    deviceStore.load().catch((e) => { loadError.value = e instanceof Error ? e.message : String(e); });
    loadSavedLayout();
});
onBeforeUnmount(() => destroyGrid());
// tab 切换：v-if 销毁旧容器（setGridRef(null) → destroyGrid），新容器挂载后重新 init；
// 设备列表变化也要重新布局（设备异步到达时容器可能已 init）
watch([() => deviceStore.list, roomTabValue], () => {
    loadSavedLayout();
    nextTick(syncGrid);
});
</script>

<style scoped>
.device-item {
    border-radius: 12px;
}
.device-item.selected {
    outline: 3px solid #3b82f6;
    outline-offset: 2px;
}
.device-item :deep(.device-card) {
    height: 100%;
}
</style>
