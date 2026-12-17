<template>
    <NLayoutFooter bordered class="status-bar">
        <NSpace class="status-inner" justify="space-between" align="center" :wrap="false" :size="14">
            <NSpace align="center" :wrap="false" :size="8">
                <span class="status-dot" :class="connected ? 'is-online' : 'is-offline'"></span>
                <span class="status-text">{{ connected ? t('status.connected') : t('status.disconnected') }}</span>
                <span v-if="syncing" class="sync-indicator">
                    <span class="sync-spinner"></span>
                    {{ t('statusbar.syncing') }}
                </span>
                <span v-if="auth.isLoggedIn && accountLabel" class="account" :title="auth.session?.nickName">{{ accountLabel }}</span>
            </NSpace>

            <NSpace align="center" :wrap="false" :size="14">
                <span v-if="offlineDevices > 0" class="stat stat--offline">{{ t('status.offlineCount', { count: offlineDevices }) }}</span>
                <span class="stat stat--online">{{ t('status.onlineCount', { count: onlineDevices }) }}</span>
                <span class="stat stat--total">{{ t('status.devicesCount', { count: totalDevices }) }}</span>
                <span class="clock">{{ now }}</span>
            </NSpace>
        </NSpace>
    </NLayoutFooter>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount } from 'vue';
import dayjs from 'dayjs';
import { useI18n } from '@/composables/useI18n';
import { useAuthStore } from '@/stores/modules/auth';
import { useDeviceStore } from '@/stores/modules/device';
import { mask } from '@/utils/tools';

const { t } = useI18n();
const auth = useAuthStore();
const devices = useDeviceStore();

const connected = computed(() => auth.isLoggedIn);
const syncing = computed(() => devices.syncing);
const totalDevices = computed(() => devices.list.length);
const onlineDevices = computed(() => devices.onlineCount);
const offlineDevices = computed(() => totalDevices.value - onlineDevices.value);

// 左下角当前登录账号（脱敏显示）
const accountLabel = computed(() => {
    const name = auth.session?.nickName || auth.session?.userId || '';
    return name ? mask(name, 3, 4) : '';
});

// 实时时钟
const now = ref(dayjs().format('HH:mm:ss'));
let timer: number | undefined;
onMounted(() => {
    timer = window.setInterval(() => { now.value = dayjs().format('HH:mm:ss'); }, 1000);
});
onBeforeUnmount(() => {
    if (timer) window.clearInterval(timer);
});
</script>

<style scoped>
.status-bar {
    display: flex;
    align-items: center;
    height: 28px;
    font-size: 12px;
    line-height: 1;
    flex-shrink: 0;
    color: #777;
    user-select: none;
    --text-muted: #999;
}

/* footer 的 padding 被全局 !important 清零，横向留白放在内部 NSpace 上 */
.status-inner {
    width: 100%;
    padding: 0 14px;
}

:global(.dark) .status-bar {
    color: #999;
    --text-muted: #666;
}

/* 连接状态圆点 */
.status-dot {
    display: block;
    position: relative;
    width: 8px;
    height: 8px;
    border-radius: 50%;
}

.status-dot.is-online {
    background-color: #2ba471;
}

/* 在线时用同色做扩散光圈 */
.status-dot.is-online::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: 50%;
    background-color: #2ba471;
    animation: status-ping 2.2s cubic-bezier(0, 0, 0.2, 1) infinite;
}

.status-dot.is-offline {
    background-color: #d94a6d;
}

@keyframes status-ping {
    0% {
        transform: scale(1);
        opacity: 0.55;
    }
    70%,
    100% {
        transform: scale(2.5);
        opacity: 0;
    }
}

/* 同步中指示 */
.sync-indicator {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    color: var(--text-muted);
}

.sync-spinner {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    border: 1.5px solid rgba(0, 0, 0, 0.12);
    border-top-color: rgba(0, 0, 0, 0.45);
    animation: status-spin 0.7s linear infinite;
}

:global(.dark) .sync-spinner {
    border-color: rgba(255, 255, 255, 0.15);
    border-top-color: rgba(255, 255, 255, 0.55);
}

@keyframes status-spin {
    to {
        transform: rotate(360deg);
    }
}

/* 当前登录账号（脱敏） */
.account {
    color: var(--text-muted);
    white-space: nowrap;
}

/* 设备统计 */
.stat {
    white-space: nowrap;
}

.stat--offline {
    color: #d94a6d;
}

.stat--online {
    color: #2ba471;
    font-weight: 500;
}

.stat--total {
    color: var(--text-muted);
}

/* 时钟 */
.clock {
    font-variant-numeric: tabular-nums;
    color: var(--text-muted);
    letter-spacing: 0.5px;
}
</style>