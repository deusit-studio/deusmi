<template>
  <result title="500 Internal Server Error" type="500" :tip="$t('pages.result.500.subtitle')">
    <NButton @click="() => router.push('/')">{{ $t('pages.result.500.back') }}</NButton>
  </result>
</template>
<script setup lang="ts">
import { useRouter } from 'vue-router';

import Result from '@/components/result/index.vue';

defineOptions({
  name: 'Result500',
});

const router = useRouter();
</script>