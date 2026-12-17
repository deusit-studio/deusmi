<script setup lang="ts">
import { ref, watch, onMounted } from 'vue';
import {
  NModal, NInput, NSwitch, NSelect, NButton,
} from 'naive-ui';
import { useI18n } from '../../composables/useI18n';
import { useDeviceStore } from '../../stores/modules/device';
import type { Scene } from '../../types';

const props = defineProps<{ scene: Scene | null }>();
const emit = defineEmits<{ (e: 'close'): void; (e: 'saved', s: Scene): void }>();

const { t } = useI18n();
const devicesStore = useDeviceStore();
const saving = ref(false);

const ICONS = ['🏠','🌙','📍','🎬','💡','🔌','🎵','📺','🛏️','🚗','🌡️','🔔','⏰','🌟','❤️','⚡','🔥','💧','🎮','🌿'];
const pickedIcon = ref('🏠');
const name = ref('');
const enabled = ref(true);
const pickedDeviceIds = ref<string[]>([]);

const isEdit = ref(false);

watch(
  () => props.scene,
  (s) => {
    if (s) {
      isEdit.value = true;
      name.value = s.name;
      pickedIcon.value = s.icon;
      enabled.value = s.enabled;
      pickedDeviceIds.value = [...s.deviceIds];
    } else {
      isEdit.value = false;
      name.value = '';
      pickedIcon.value = '🏠';
      enabled.value = true;
      pickedDeviceIds.value = [];
    }
  },
  { immediate: true },
);

onMounted(() => {
  // 打开表单时确保设备已加载，否则「关联设备」下拉为空：
  // 直接进入场景页时只拉场景/家庭结构，不拉设备列表（devices.list 仍为 null）
  if (devicesStore.list == null) {
    devicesStore.load().catch(() => {});
  }
});

const deviceOptions = () =>
  (devicesStore.list ?? []).map((d) => ({ label: `${d.room ?? ''} · ${d.name}`, value: d.id }));

function handleSave() {
  if (!name.value.trim()) return;
  saving.value = true;
  const out: Scene = {
    id: props.scene?.id ?? 's' + Date.now(),
    name: name.value.trim(),
    icon: pickedIcon.value,
    enabled: enabled.value,
    deviceIds: pickedDeviceIds.value,
  };
  emit('saved', out);
  saving.value = false;
  emit('close');
}
</script>

<template>
  <NModal
    :show="true"
    :on-update:show="(v: boolean) => !v && emit('close')"
    preset="card"
    style="width: 440px"
    :title="isEdit ? t('scenes.editScene') : t('scenes.addScene')"
  >
    <div class="space-y-4">
      <!-- 名称 -->
      <NInput v-model:value="name" :placeholder="t('scenes.name')" size="large" />

      <!-- 图标选择 -->
      <div>
        <div class="text-xs text-gray-400 mb-1">{{ t('scenes.icon') }}</div>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="ic in ICONS"
            :key="ic"
            class="w-9 h-9 rounded text-lg flex items-center justify-center border-2 transition-all duration-150 cursor-pointer"
            :class="pickedIcon === ic
              ? 'border-[var(--primary,#2080f0)] bg-blue-50 dark:bg-blue-900/30 scale-110'
              : 'border-transparent hover:scale-105'"
            @click="pickedIcon = ic"
          >{{ ic }}</button>
        </div>
      </div>

      <!-- 启用 -->
      <div class="flex items-center gap-3">
        <span class="text-sm">{{ t('scenes.enabled') }}</span>
        <NSwitch v-model:value="enabled" />
      </div>

      <!-- 关联设备 -->
      <div>
        <div class="text-xs text-gray-400 mb-1">{{ t('scenes.noDevices') }}</div>
        <NSelect
          v-model:value="pickedDeviceIds"
          :options="deviceOptions()"
          multiple
          :placeholder="t('scenes.selectDevices')"
        />
      </div>

      <!-- 按钮 -->
      <div class="flex justify-end gap-2 pt-2">
        <NButton size="small" @click="emit('close')">{{ t('common.cancel') }}</NButton>
        <NButton type="primary" size="small" :loading="saving" :disabled="!name.trim()" @click="handleSave">
          {{ t('common.save') }}
        </NButton>
      </div>
    </div>
  </NModal>
</template>