<template>
  <result title="404 Not Found" type="404" :tip="$t('pages.result.404.subtitle')">
    <NButton @click="() => router.push('/')">{{ $t('pages.result.404.back') }}</NButton>
  </result>
</template>
<script setup lang="ts">
import { useRouter } from 'vue-router';

import Result from '@/components/result/index.vue';

defineOptions({
  name: 'Result404',
});

const router = useRouter();
</script>
