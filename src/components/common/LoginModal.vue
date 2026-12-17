<template>
    <NModal :show="show" preset="card" style="width: 420px" :title="t('login.title')" @update:show="(v: boolean) => !v && emit('dismiss')">
        <LoginForm @success="emit('dismiss')" @dismiss="emit('dismiss')" />
    </NModal>
</template>

<script setup lang="ts">
import { NModal } from 'naive-ui';
import { useI18n } from '../../composables/useI18n';
import LoginForm from './LoginForm.vue';

defineProps<{ show: boolean }>();
const emit = defineEmits<{ (e: 'dismiss'): void }>();

const { t } = useI18n();
</script>