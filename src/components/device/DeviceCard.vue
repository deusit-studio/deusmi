<template>
    <NCard size="small" hoverable :class="['device-card cursor-pointer transition-all duration-200', { 'dragging-card': dragging }]"
        @click="$emit('click')"
        @pointerdown="onPointerDown" @pointermove="onPointerMove" @pointerup="onPointerUp" @pointercancel="onPointerUp">
        <template #header>
            <div class="flex items-center justify-between gap-1">
                <div class="flex items-center gap-1.5 min-w-0">
                    <span class="text-base shrink-0">{{ deviceIcons[device.type || 'other'] || '📱' }}</span>
                    <span class="font-medium text-sm truncate">{{ device.name }}</span>
                </div>
                <div class="flex items-center gap-1 shrink-0">
                    <NButton v-if="isCamera && device.isOnline" size="tiny" quaternary circle
                        :title="t('camera.watchLive')" @click.stop="emit('live')">
                        <span class="text-xs">▶</span>
                    </NButton>
                    <NTag :type="device.isOnline ? 'success' : 'default'" size="tiny">
                        {{ device.isOnline ? t('common.online') : t('common.offline') }}
                    </NTag>
                </div>
            </div>
        </template>

        <div class="text-xs text-gray-400 space-y-0.5">
            <div>{{ device.room }}</div>
            <div>{{ device.model }}</div>
        </div>

        <!-- 快捷操作：开关 / 亮度 / 风速 / 目标温度 / 模式 -->
        <div v-if="device.isOnline && hasQuickActions"
            class="mt-2 pt-2 border-t border-gray-100 dark:border-gray-800 flex items-center gap-2 flex-wrap"
            @click.stop>
            <NSwitch v-if="powerProp" :value="!!current(powerProp.key)" size="small" :disabled="busy"
                @update:value="onPower" />

            <div v-if="brightnessProp" class="flex items-center gap-1.5 min-w-0" style="min-width: 140px">
                <span class="text-xs opacity-60 shrink-0">☀</span>
                <NSlider :value="localBrightness" :min="brightnessRange.min" :max="brightnessRange.max"
                    :step="brightnessRange.step" :disabled="busy" class="flex-1" @update:value="onBrightnessChange"
                    @dragstart="onBrightnessDragStart" @dragend="onBrightnessDragEnd" />
                <span class="text-xs w-7 text-right shrink-0 opacity-60">{{ localBrightness }}</span>
            </div>

            <NSelect v-if="fanProp && fanProp.values?.length" :value="selectValue(fanProp)"
                :options="enumOptions(fanProp)" size="tiny" :disabled="busy" class="w-24 shrink-0"
                @update:value="onFanLevel" />
            <div v-else-if="fanProp" class="flex items-center gap-1.5 min-w-0" style="min-width: 120px">
                <span class="text-xs opacity-60 shrink-0">🌬</span>
                <NSlider :value="Number(current(fanProp.key))" :min="fanProp.min ?? 0" :max="fanProp.max ?? 3"
                    :step="fanProp.step ?? 1" :disabled="busy" class="flex-1" @update:value="onFanLevel" />
            </div>

            <div v-if="targetTempProp" class="flex items-center gap-1.5 min-w-0" style="min-width: 120px">
                <span class="text-xs opacity-60 shrink-0">🌡</span>
                <NSlider :value="Number(current(targetTempProp.key))" :min="targetTempProp.min ?? 16"
                    :max="targetTempProp.max ?? 30" :step="targetTempProp.step ?? 1" :disabled="busy" class="flex-1"
                    @update:value="onTargetTemp" />
                <span class="text-xs w-9 text-right shrink-0 opacity-60">{{ current(targetTempProp.key) }}°</span>
            </div>

            <NSelect v-if="modeProp && modeProp.values?.length" :value="selectValue(modeProp)"
                :options="enumOptions(modeProp)" size="tiny" :disabled="busy" class="w-28 shrink-0"
                @update:value="onMode" />
        </div>
    </NCard>
</template>
<script setup lang="ts">
import { ref, computed, watch, onBeforeUnmount } from 'vue';
import { NCard, NTag, NSwitch, NSlider, NSelect, NButton } from 'naive-ui';
import { useI18n } from '../../composables/useI18n';
import { useSettingStore } from '../../stores/modules/setting';
import { playSwitchSound } from '../../utils/sound';
import type { DeviceInfo, DeviceType, DeviceProperty } from '@deusmi/miot';

const props = defineProps<{ device: DeviceInfo; busy?: boolean; dragging?: boolean }>();
const emit = defineEmits<{
    (e: 'click'): void;
    (e: 'update', patch: Record<string, number | boolean | string>): void;
    (e: 'live'): void;
    (e: 'longpress'): void;
}>();

// 长按 500ms 触发拖动排序（移动/松手取消）
let longPressTimer: ReturnType<typeof setTimeout> | null = null;
let longPressStart: { x: number; y: number } | null = null;
function onPointerDown(e: PointerEvent) {
    longPressStart = { x: e.clientX, y: e.clientY };
    longPressTimer = setTimeout(() => emit('longpress'), 500);
}
function onPointerMove(e: PointerEvent) {
    if (longPressStart && Math.hypot(e.clientX - longPressStart.x, e.clientY - longPressStart.y) > 10) {
    clearLongPress();
}
}
function onPointerUp() {
    clearLongPress();
}
function clearLongPress() {
    if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; }
    longPressStart = null;
}
onBeforeUnmount(clearLongPress);

const { t, te, locale } = useI18n();
const isZh = computed(() => (locale.value || '').toLowerCase().startsWith('zh'));

const deviceIcons: Record<DeviceType, string> = {
    light: '💡',
    switch: '🔌',
    plug: '🔌',
    sensor: '🌡️',
    climate: '❄️',
    curtain: '🪟',
    vacuum: '🧹',
    camera: '📷',
    other: '📱',
};

/** 取某语义下第一个可写属性 */
function findProp(kind: string): DeviceProperty | undefined {
    return props.device.properties?.find((p) => p.kind === kind && p.writable);
}

const powerProp = computed(() => findProp('power'));
const brightnessProp = computed(() => findProp('brightness'));
const modeProp = computed(() => findProp('mode'));
const fanProp = computed(() => findProp('fanLevel'));
const targetTempProp = computed(() => findProp('targetTemp'));

const isCamera = computed(() => props.device.type === 'camera');

const hasQuickActions = computed(
    () => !!(powerProp.value || brightnessProp.value || fanProp.value || targetTempProp.value || modeProp.value)
);

// 亮度：应用层 1–100%，拖动即时反馈，停顿/松手后提交
const brightnessRange = computed(() => ({
    min: brightnessProp.value?.appMin ?? brightnessProp.value?.min ?? 1,
    max: brightnessProp.value?.appMax ?? brightnessProp.value?.max ?? 100,
    step: brightnessProp.value?.appStep ?? 1,
}));
const localBrightness = ref(brightnessRange.value.min);
const dragging = ref(false);
let brightnessTimer: ReturnType<typeof setTimeout> | null = null;

/*watch(
    () => props.device.state[brightnessProp.value?.key ?? ''],
    (v) => {
        if (dragging.value) return;
        const nv = Number(v ?? brightnessRange.value.min);
        if (nv !== localBrightness.value) localBrightness.value = nv;
    },
);*/

function onBrightnessChange(v: number | number[]) {
    const val = Array.isArray(v) ? v[0] : v;
    localBrightness.value = val;
    if (brightnessTimer) clearTimeout(brightnessTimer);
    brightnessTimer = setTimeout(() => emitSet(brightnessProp.value, val), 300);
}

function onBrightnessDragStart() {
    dragging.value = true;
    if (brightnessTimer) clearTimeout(brightnessTimer);
}

function onBrightnessDragEnd() {
    dragging.value = false;
    if (brightnessTimer) clearTimeout(brightnessTimer);
    emitSet(brightnessProp.value, localBrightness.value);
}

function emitSet(p: DeviceProperty | undefined, value: number | boolean | string) {
    if (p) emit('update', { [p.key]: value });
}

function onPower(v: boolean) {
    emitSet(powerProp.value, v);
    if (useSettingStore().switchSound) playSwitchSound();
}

function onMode(v: string | number) {
    emitSet(modeProp.value, v);
}

function onFanLevel(v: number | string) {
    emitSet(fanProp.value, v);
}

function onTargetTemp(v: number | number[]) {
    emitSet(targetTempProp.value, Array.isArray(v) ? v[0] : v);
}

/** 枚举属性 → 选项（值描述优先走 i18n） */
function enumOptions(p?: DeviceProperty) {
    return (p?.values ?? []).map((v) => ({ label: valueLabel(p!, v.value), value: v.value }));
}

function valueLabel(p: DeviceProperty, value: number | string): string {
    const entry = p.values?.find((v) => v.value === value);
    if (!entry) return String(value);
    if (isZh.value) return entry.zhLabel || entry.label;
    const key = `devices.modes.${String(entry.label).toLowerCase()}`;
    return te(key) ? t(key) : entry.label;
}

function current(key?: string): number | boolean | string {
    return key ? (props.device.state?.[key] ?? 0) : 0;
}

/** 枚举/选择控件的值（string|number） */
function selectValue(p?: DeviceProperty): string | number {
    return p ? (props.device.state?.[p.key] as string | number) ?? '' : '';
}

onBeforeUnmount(() => {
    if (brightnessTimer) clearTimeout(brightnessTimer);
});
</script>
<style scoped>
.device-card:hover {
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);
}

.dragging-card {
    opacity: 0.5;
    transform: scale(0.98);
}

:global(.dark) .device-card:hover {
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
}
</style>