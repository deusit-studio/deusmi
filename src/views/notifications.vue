<script setup lang="ts">
import { NButton, NTag, NSpin } from 'naive-ui';
import { useI18n } from '../composables/useI18n';
import { useNotificationsStore } from '../stores/modules/notifications';
import { useAuthStore } from '../stores/modules/auth';

const { t } = useI18n();
const store = useNotificationsStore();
const auth = useAuthStore();

function handleMarkAllRead() {
  if (!auth.isLoggedIn) { auth.requestLogin(); return; }
  store.markAllRead().catch(() => { /* guard triggered */ });
}

const levelType: Record<string, 'info' | 'warning' | 'error'> = {
  info: 'info',
  warn: 'warning',
  error: 'error',
};
</script>

<template>
  <div class="p-6 space-y-4">
    <div class="flex items-center justify-between">
      <h1 class="text-xl font-semibold">{{ t('notifications.title') }}</h1>
      <NButton
        v-if="store.unreadCount > 0"
        size="small"
        secondary
        @click="handleMarkAllRead()"
      >
        {{ t('notifications.markAllRead') }}
      </NButton>
    </div>
    <NSpin :show="!store.loaded">
      <div v-if="store.items.length === 0" class="flex flex-col items-center justify-center py-16 text-gray-400">
        <div class="text-5xl mb-4">🔔</div>
        <div class="text-sm">{{ t('notifications.empty') }}</div>
        <div class="text-xs mt-1 text-gray-300 dark:text-gray-600">{{ t('notifications.emptyHint') }}</div>
      </div>
      <div v-else class="space-y-2">
        <div
          v-for="n in store.items"
          :key="n.id"
          class="p-3 rounded border border-solid border-[#e5e5e5] dark:border-[#333] cursor-pointer transition-colors hover:bg-gray-50 dark:hover:bg-[#2a2a2a]"
          :class="{ 'opacity-60': n.read }"
          @click="store.markRead(n.id)"
        >
          <div class="flex items-center gap-2">
            <NTag :type="levelType[n.level]" size="tiny" />
            <span class="font-medium text-sm">{{ n.title }}</span>
            <span v-if="!n.read" class="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
          </div>
          <div class="text-xs text-gray-500 mt-1">{{ n.content }}</div>
          <div class="text-xs text-gray-400 mt-0.5">{{ new Date(n.time).toLocaleString() }}</div>
        </div>
      </div>
    </NSpin>
  </div>
</template>