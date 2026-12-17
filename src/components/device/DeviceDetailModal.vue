<script setup lang="ts">
import { ref, computed, watch, onBeforeUnmount } from 'vue';
import { NModal, NSwitch, NSlider, NSelect, NTag, NText, NButton, NInput } from 'naive-ui';
import { useI18n } from '../../composables/useI18n';
import { useDeviceStore } from '../../stores/modules/device';
import { useAuthStore } from '../../stores/modules/auth';
import type { DeviceInfo, DeviceProperty } from '@deusmi/miot';

const props = defineProps<{ device: DeviceInfo | null }>();
const emit = defineEmits<{ (e: 'close'): void; (e: 'live', device: DeviceInfo): void }>();

const { t, te, locale } = useI18n();
const isZh = computed(() => (locale.value || '').toLowerCase().startsWith('zh'));
const store = useDeviceStore();
const auth = useAuthStore();

const state = ref<Record<string, number | boolean | string>>({});
const name = ref('');
const error = ref('');

watch(
  () => props.device,
  (d) => {
    if (d) {
      state.value = { ...d.state };
      name.value = d.name;
      error.value = '';
    }
  },
  { immediate: true }
);

const visible = computed({
  get: () => !!props.device,
  set: (v) => {
    if (!v) emit('close');
  },
});

type ControlKind = 'switch' | 'slider' | 'select' | 'input' | 'readonly';

interface Control {
  prop: DeviceProperty;
  kind: ControlKind;
}

function controlKind(p: DeviceProperty): ControlKind {
  if (p.type === 'bool') return p.writable ? 'switch' : 'readonly';
  if (p.values?.length) return p.writable ? 'select' : 'readonly';
  if (p.type === 'number' && p.min != null && p.max != null) return p.writable ? 'slider' : 'readonly';
  if (p.type === 'string' && p.writable) return 'input';
  return 'readonly';
}

const controls = computed<Control[]>(() =>
  (props.device?.properties ?? [])
    .filter((p) => p.readable || p.writable)
    .map((p) => ({ prop: p, kind: controlKind(p) }))
);

function selectState(p: DeviceProperty): string | number {
  return state.value[p.key] as string | number;
}

function sliderRange(p: DeviceProperty) {
  return {
    min: p.appMin ?? p.min ?? 0,
    max: p.appMax ?? p.max ?? 100,
    step: p.appStep ?? p.step ?? 1,
  };
}

function enumOptions(p: DeviceProperty) {
  return (p.values ?? []).map((v) => ({ label: valueLabel(p, v.value), value: v.value }));
}

/** 属性名标签：已知语义走 i18n，否则用 spec 描述 */
const PROP_KEY_BY_KIND: Record<string, string> = {
  power: 'devices.power',
  brightness: 'devices.brightness',
  colorTemp: 'devices.colorTemp',
  mode: 'devices.mode',
  fanLevel: 'devices.fanLevel',
  targetTemp: 'devices.targetTemp',
  temperature: 'devices.temperature',
  humidity: 'devices.humidity',
  swing: 'devices.swing',
  position: 'devices.position',
};

function propLabel(p: DeviceProperty): string {
  const k = PROP_KEY_BY_KIND[p.kind];
  if (k && te(k)) return t(k);
  if (isZh.value) return p.zhName || p.name || p.kind || p.key;
  return p.name || p.kind || p.key;
}

function valueLabel(p: DeviceProperty, value: number | string): string {
  const entry = p.values?.find((v) => v.value === value);
  if (!entry) return String(value);
  if (isZh.value) return entry.zhLabel || entry.label;
  const key = `devices.modes.${String(entry.label).toLowerCase()}`;
  return te(key) ? t(key) : entry.label;
}

function display(p: DeviceProperty): string {
  const v = state.value[p.key];
  if (p.kind === 'temperature') return `${Number(v).toFixed(1)}°C`;
  if (p.kind === 'targetTemp' || p.kind === 'colorTemp') return `${v}${p.kind === 'colorTemp' ? 'K' : '°C'}`;
  if (p.kind === 'humidity' || (p.unit === 'percentage' && p.kind === 'brightness')) return `${v}%`;
  if (p.type === 'bool') return v ? t('common.online') : t('common.offline');
  return String(v ?? '—');
}

// ---------------------------------------------------------------------------
// 即时提交：改哪个属性就提交哪个，无需点「保存」
// ---------------------------------------------------------------------------

const controlDisabled = computed(() => {
  if (!props.device) return true;
  if (!props.device.online) return true;
  return store.isBusy(props.device.did);
});

/** 提交单个属性变化（开关/选择 → 立即；滑块 → 停顿后；输入框 → 失焦/回车后） */
function commitProp(p: DeviceProperty, v: number | boolean | string) {
  if (!props.device) return;
  if (!auth.isLoggedIn) {
    auth.requestLogin();
    return;
  }
  state.value = { ...state.value, [p.key]: v };
  if (!props.device.online) return;
  error.value = '';
  store.updateDeviceState(props.device.did, { [p.key]: v }).catch((e) => {
    if (e instanceof Error && e.message === 'Login required') return; // 已触发登录弹窗
    error.value = e instanceof Error ? e.message : String(e);
  });
}

function onSwitch(p: DeviceProperty, v: boolean) {
  commitProp(p, v);
}

function onSelect(p: DeviceProperty, v: number | string) {
  commitProp(p, v);
}

// 滑块：拖动过程中只更新本地值，停顿 300ms 后提交，避免每次 tick 都发请求
const sliderTimers = new Map<string, ReturnType<typeof setTimeout>>();

function onSliderChange(p: DeviceProperty, v: number | number[]) {
  const val = Array.isArray(v) ? v[0] : v;
  state.value = { ...state.value, [p.key]: val };
  const t = sliderTimers.get(p.key);
  if (t) clearTimeout(t);
  sliderTimers.set(
    p.key,
    setTimeout(() => {
      sliderTimers.delete(p.key);
      commitProp(p, val);
    }, 300)
  );
}

// 文本输入：编辑时不提交，失焦/回车后提交
function onInputChange(p: DeviceProperty, v: string) {
  state.value = { ...state.value, [p.key]: v };
}

function onInputCommit(p: DeviceProperty) {
  commitProp(p, state.value[p.key] as string);
}

function commitName() {
  if (!props.device) return;
  const newName = name.value.trim();
  if (!newName || newName === props.device.name) return;
  error.value = '';
  store.renameDevice(props.device.did, newName).catch((e) => {
    if (e instanceof Error && e.message === 'Login required') return;
    error.value = e instanceof Error ? e.message : String(e);
  });
}

onBeforeUnmount(() => {
  for (const t of sliderTimers.values()) clearTimeout(t);
  sliderTimers.clear();
});
</script>

<template>
  <NModal
    :show="visible"
    :on-update:show="(v: boolean) => (visible = v)"
    :mask-closable="true"
    preset="card"
    :title="device?.name ?? ''"
    style="width: 480px"
  >
    <template #header-extra>
      <NTag :type="device?.online ? 'success' : 'default'" size="small">
        {{ device?.online ? t('common.online') : t('common.offline') }}
      </NTag>
    </template>

    <div v-if="device" class="space-y-4">
      <div class="pt-1">
        <n-text depth="3" class="text-3">{{ device.room }} · {{ device.model }}</n-text>
      </div>

      <!-- 名称 -->
      <div class="flex items-center justify-between gap-4">
        <div class="flex-1">
          <div class="text-3 font-medium">{{ t('devices.deviceName') }}</div>
        </div>
        <div class="w-52">
          <NInput
            v-model:value="name"
            size="small"
            @blur="commitName"
            @keyup.enter="commitName"
          />
        </div>
      </div>

      <!-- 根据动态属性渲染控件（改动即提交） -->
      <div v-for="c in controls" :key="c.prop.key" class="flex items-center justify-between gap-4">
        <div class="flex-1 min-w-0">
          <div class="text-3 font-medium">{{ propLabel(c.prop) }}</div>
          <div v-if="c.kind !== 'switch' && c.kind !== 'select'" class="text-3" style="opacity: 0.75">
            {{ display(c.prop) }}
          </div>
        </div>

        <div class="w-44">
          <NSwitch
            v-if="c.kind === 'switch'"
            :value="!!state[c.prop.key]"
            :disabled="controlDisabled"
            @update:value="(v: boolean) => onSwitch(c.prop, v)"
          />
          <NSlider
            v-else-if="c.kind === 'slider'"
            :value="Number(state[c.prop.key])"
            :min="sliderRange(c.prop).min"
            :max="sliderRange(c.prop).max"
            :step="sliderRange(c.prop).step"
            :disabled="controlDisabled"
            @update:value="(v: number | number[]) => onSliderChange(c.prop, v)"
          />
          <NSelect
            v-else-if="c.kind === 'select'"
            :value="selectState(c.prop)"
            :options="enumOptions(c.prop)"
            size="small"
            :disabled="controlDisabled"
            @update:value="(v: number | string) => onSelect(c.prop, v)"
          />
          <NInput
            v-else-if="c.kind === 'input'"
            :value="String(state[c.prop.key])"
            size="small"
            :disabled="controlDisabled"
            @update:value="(v: string) => onInputChange(c.prop, v)"
            @blur="onInputCommit(c.prop)"
            @keyup.enter="onInputCommit(c.prop)"
          />
          <n-text v-else depth="3">{{ display(c.prop) }}</n-text>
        </div>
      </div>

      <NText v-if="controls.length === 0" depth="3" style="font-size: 12px">
        {{ t('devices.empty') }}
      </NText>

      <NText v-if="!device.online" type="warning" style="font-size: 12px">{{ t('devices.deviceNoResponse') }}</NText>
      <NText v-if="error" type="error" style="font-size: 12px">{{ error }}</NText>

      <div class="mt-5 flex justify-end gap-2">
        <NButton v-if="device.type === 'camera'" size="small" @click="emit('live', device)">
          ▶ {{ t('camera.watchLive') }}
        </NButton>
        <NButton size="small" @click="emit('close')">{{ t('common.close') }}</NButton>
      </div>
    </div>
  </NModal>
</template>
