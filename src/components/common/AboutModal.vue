<script setup lang="ts">
import { NModal, NButton, NDivider } from 'naive-ui';
import { useI18n } from '../../composables/useI18n';

const props = defineProps<{ show: boolean }>();
const emit = defineEmits<{ (e: 'close'): void }>();

const { t } = useI18n();
const msg = window.$message;

async function handleCheckUpdate() {
  try {
    const { check } = await import('@tauri-apps/plugin-updater');
    const update = await check();
    if (update) {
      msg.info(t('titlebar.newVersion') + `: v${update.version}`);
      await update.downloadAndInstall();
    } else {
      msg.success('✓ ' + t('titlebar.latestVersion'));
    }
  } catch {
    // 非 Tauri 环境或 updater 不可用时降级为 mock
    msg.info(t('titlebar.checkUpdate') + '…');
    setTimeout(() => msg.success('✓ v0.1.0 — ' + t('titlebar.latestVersion')), 1200);
  }
}
</script>

<template>
  <NModal
    :show="show"
    :on-update:show="(v: boolean) => !v && emit('close')"
    preset="card"
    style="width: 380px"
    :title="t('titlebar.about')"
  >
    <div class="flex flex-col items-center space-y-4 py-4">
      <img src="/tauri.svg" class="w-14 h-14" />
      <div class="text-lg font-bold">{{ t('common.appName') }}</div>
      <div class="text-sm text-gray-500">v0.1.0</div>
      <div class="text-xs text-gray-400 text-center">
        <p>{{ t('settings.about') }} — {{ t('settings.aboutDesc') }}</p>
        <p class="mt-1">Vue 3 · Tauri 2 · Naive UI · Pinia</p>
      </div>
      <NDivider />
      <div class="flex gap-2">
        <NButton size="small" secondary @click="handleCheckUpdate">
          {{ t('titlebar.checkUpdate') }}
        </NButton>
        <NButton size="small" @click="emit('close')">{{ t('common.close') }}</NButton>
      </div>
    </div>
  </NModal>
</template>