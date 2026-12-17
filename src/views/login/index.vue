<template>
    <div class="login-page">
        <NCard class="login-card" :bordered="true">
            <div class="mb-4 flex flex-col items-center gap-2">
                <img src="/icon.svg" class="w-12 h-12" alt="DeusMi" />
                <h1 class="text-lg font-semibold m-0">{{ t('common.appName') }}</h1>
            </div>
            <LoginForm @success="onDone" @dismiss="onDone" />
        </NCard>
    </div>
</template>

<script setup lang="ts">
import { NCard } from 'naive-ui';
import { useRoute, useRouter } from 'vue-router';
import { WebviewWindow, getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';
import { isTauri } from '@/utils/env';
import LoginForm from '@/components/common/LoginForm.vue';
import { useI18n } from '@/composables/useI18n';

const { t } = useI18n();
const router = useRouter();
const route = useRoute();

function redirectTarget(): string {
    const r = route.query.redirect;
    return typeof r === 'string' && r ? r : '/';
}

async function onDone() {
    // Tauri 登录窗口：登录成功 / 取消后关闭独立窗口。
    // 用 getCurrentWebviewWindow() 关闭「当前 webview 所属的窗口」，
    // 避免 getCurrentWindow() 在 Windows 多窗口下误关主窗口导致整个应用退出。
    if (isTauri) {
        const win = getCurrentWebviewWindow();
        // 登录页若渲染在主窗口（例如会话过期被守卫重定向到 /login），
        // 登录成功后应跳回首页，而不是关闭主窗口导致整个应用退出。
        if (win.label === 'main') {
            router.replace(redirectTarget());
            return;
        }
        try {
            await win.close();
        } catch {
            // 兜底：按 label 显式关闭登录窗口
            try {
                await (await WebviewWindow.getByLabel('login'))?.close();
            } catch { /* 忽略，窗口可能已关闭 */ }
        }
        return;
    }
    // Web 直浏览登录页：完成后回到来源页
    router.replace(redirectTarget());
}
</script>

<style scoped>
.login-page {
    min-height: 100vh;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;
    background: linear-gradient(135deg, #f0f2f5 0%, #e6ecf5 100%);
}

:global(.dark) .login-page {
    background: linear-gradient(135deg, #18181c 0%, #101014 100%);
}

.login-card {
    width: 100%;
    max-width: 440px;
}
</style>
