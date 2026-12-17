<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { NButton, NCard, NTag, NSpin, NPopconfirm } from 'naive-ui';
import { useI18n } from '../composables/useI18n';
import { useScenesStore } from '../stores/modules/scenes.ts';
import SceneFormModal from '../components/common/SceneFormModal.vue';
import { useAuthStore } from '../stores/modules/auth.ts';
import type { Scene } from '../types';

const { t } = useI18n();
const store = useScenesStore();
const auth = useAuthStore();
// 复用离散 API（window.$message）：本项目未挂 NMessageProvider，useMessage() 会抛错
const msg = window.$message;

onMounted(() => {
  if (!auth.isLoggedIn) return;
  if (store.loaded) return;
  store.sync().catch((e) => {
    if (e instanceof Error && e.message === 'Login required') return;
    console.warn('[deusmi] load scenes failed:', e);
  });
});

const formScene = ref<Scene | null>(null);
const formOpen = ref(false);

function handleAdd() {
  if (!auth.isLoggedIn) { auth.requestLogin(); return; }
  formScene.value = null;
  formOpen.value = true;
}
function handleEdit(s: Scene) {
  if (!auth.isLoggedIn) { auth.requestLogin(); return; }
  formScene.value = { ...s };
  formOpen.value = true;
}
async function handleSaved(s: Scene) {
  try {
    if (formScene.value) {
      await store.updateScene(s);
      msg.success(t('common.save') + ' ✓');
    } else {
      await store.addScene(s);
      msg.success(t('scenes.addScene') + ' ✓');
    }
    formOpen.value = false;
  } catch { /* guard 已触发 loginModal */ }
}
async function handleDelete(id: string) {
  try {
    if (!auth.isLoggedIn) { auth.requestLogin(); return; }
    await store.deleteScene(id);
    msg.success(t('common.save') + ' ✓');
  } catch { /* guard 已触发 loginModal */ }
}
async function handleRun(id: string) {
  try {
    if (!auth.isLoggedIn) { auth.requestLogin(); return; }
    await store.run(id);
    msg.success('✓ Done');
  } catch { /* guard 已触发 loginModal */ }
}
</script>

<template>
  <div class="p-6 space-y-4">
    <div class="flex items-center justify-between">
      <h1 class="text-xl font-semibold">{{ t('scenes.title') }}</h1>
      <NButton size="small" type="primary" @click="handleAdd">{{ t('scenes.addScene') }}</NButton>
    </div>

    <NSpin :show="!store.loaded">
      <div v-if="store.scenes.length === 0" class="flex flex-col items-center justify-center py-16 text-gray-400">
        <div class="text-5xl mb-4">🎬</div>
        <div class="text-sm">{{ t('notifications.empty') }}</div>
        <NButton size="small" secondary class="mt-3" @click="handleAdd">
          {{ t('scenes.createFirst') }}
        </NButton>
      </div>
      <TransitionGroup
        v-else
        name="scene"
        tag="div"
        class="grid grid-cols-1 sm:grid-cols-2 gap-3"
      >
        <NCard v-for="s in store.scenes" :key="s.id" size="small" class="scene-card transition-all duration-200">
          <template #header>
            <div class="flex items-center gap-2">
              <span class="text-lg">{{ s.icon }}</span>
              <span class="text-base font-medium">{{ s.name }}</span>
              <NTag :type="s.enabled ? 'success' : 'default'" size="tiny">
                {{ s.enabled ? t('scenes.enabled') : t('scenes.disabled') }}
              </NTag>
            </div>
          </template>
          <div class="text-xs text-gray-400 mb-2">{{ s.deviceIds.length }} {{ t('scenes.noDevices') }}</div>
          <div class="flex items-center justify-between gap-2">
            <NButton
              size="tiny"
              type="info"
              :loading="store.runningId === s.id"
              :disabled="!s.enabled"
              @click="handleRun(s.id)"
            >
              {{ t('scenes.run') }}
            </NButton>
            <div class="flex gap-1">
              <NButton size="tiny" quaternary @click="handleEdit(s)">✏️</NButton>
              <NPopconfirm @positive-click="handleDelete(s.id)">
                <template #trigger><NButton size="tiny" quaternary type="error">🗑️</NButton></template>
                {{ t('scenes.deleteConfirm').replace('{name}', s.name) }}
              </NPopconfirm>
            </div>
          </div>
        </NCard>
      </TransitionGroup>
    </NSpin>

    <SceneFormModal
      v-if="formOpen"
      :scene="formScene"
      @close="formOpen = false"
      @saved="handleSaved"
    />
  </div>
</template>

<style scoped>
.scene-enter-active { transition: all 0.3s ease-out; }
.scene-leave-active { transition: all 0.2s ease-in; position: absolute; }
.scene-enter-from { opacity: 0; transform: translateY(12px) scale(0.96); }
.scene-leave-to { opacity: 0; transform: scale(0.9); }
.scene-move { transition: transform 0.25s ease; }
.scene-card:hover { transform: translateY(-2px); box-shadow: 0 4px 12px rgba(0,0,0,0.06); }
:global(.dark) .scene-card:hover { box-shadow: 0 4px 12px rgba(0,0,0,0.3); }
</style>