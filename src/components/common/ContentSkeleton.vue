<script setup lang="ts">
import { NSkeleton } from 'naive-ui';

defineProps<{
  rows?: number;
  type?: 'card' | 'list';
}>();

const defaults = { rows: 3, type: 'card' as const };
</script>

<template>
  <div class="p-6 space-y-4">
    <NSkeleton height="28px" width="120px" :sharp="false" />
    <div v-if="(type || defaults.type) === 'card'" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
      <div v-for="i in (rows || defaults.rows)" :key="i" class="p-4 rounded border border-solid border-[#e5e5e5] dark:border-[#333]">
        <NSkeleton height="20px" width="60%" :sharp="false" />
        <NSkeleton height="14px" width="40%" :sharp="false" class="mt-2" />
        <NSkeleton height="14px" width="30%" :sharp="false" class="mt-1" />
      </div>
    </div>
    <div v-else class="space-y-3">
      <div v-for="i in (rows || defaults.rows)" :key="i" class="p-3 rounded border border-solid border-[#e5e5e5] dark:border-[#333]">
        <NSkeleton height="18px" width="70%" :sharp="false" />
        <NSkeleton height="14px" width="90%" :sharp="false" class="mt-1" />
      </div>
    </div>
  </div>
</template>