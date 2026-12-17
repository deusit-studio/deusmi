<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { NCard, NStatistic, NProgress, NTag, NButton, NSwitch, NSpin } from 'naive-ui';
import { useI18n } from '../composables/useI18n';
import { useHomeStore } from '../stores/modules/home';
import { useDeviceStore } from '../stores/modules/device';
import { useScenesStore } from '../stores/modules/scenes';
import { useAuthStore } from '../stores/modules/auth';
import type { DeviceInfo } from '@deusmi/miot';

const { t } = useI18n();
const home = useHomeStore();
const device = useDeviceStore();
const scenes = useScenesStore();
const auth = useAuthStore();

// —— 统计 ——
const totalCount = computed(() => device.list?.length ?? 0);
const onlineCount = computed(() => device.onlineCount);
const sceneCount = computed(() => scenes.scenes.length);
const enabledSceneCount = computed(() => scenes.scenes.filter((s) => s.enabled).length);
const onlineRate = computed(() =>
    totalCount.value > 0 ? Math.round((onlineCount.value / totalCount.value) * 100) : 0,
);

const rateTagType = computed<'success' | 'warning' | 'error' | 'default'>(() =>
    totalCount.value === 0
        ? 'default'
        : onlineRate.value === 100
            ? 'success'
            : onlineRate.value > 0
                ? 'warning'
                : 'error',
);

// —— 快捷开关设备：在线且有可写 power 属性的设备 ——
function powerPropOf(d: DeviceInfo) {
    return d.properties?.find((p) => p.kind === 'power' && p.writable);
}
const quickDevices = computed(() =>
    (device.list ?? []).filter((d) => d.isOnline && powerPropOf(d)).slice(0, 8),
);
function powerOn(d: DeviceInfo): boolean {
    const p = powerPropOf(d);
    return p ? !!d.state?.[p.key] : false;
}
function setPower(d: DeviceInfo, v: boolean) {
    const p = powerPropOf(d);
    if (!p) return;
    device.updateDeviceState(d.did, { [p.key]: v }).catch(() => { });
}

// —— 场景快捷执行 ——
const enabledScenes = computed(() => scenes.scenes.filter((s) => s.enabled));
const isUrlIcon = (icon: string) => /^https?:\/\//i.test(icon);
function runScene(id: string) {
    scenes.run(id).catch(() => { });
}

onMounted(() => {
    if (!auth.isLoggedIn) return;
    device.load().catch(() => { });
    if (!scenes.loaded) {
        scenes.sync().catch(() => { });
    }
});
</script>

<template>
    <div class="p-6 space-y-4">
        <div>
            <h1 class="text-xl font-semibold">{{ t('dashboard.title') }}</h1>
            <div v-if="home.currentHome" class="text-xs text-gray-400 mt-0.5">
                {{ home.currentHome.name }}
            </div>
        </div>

        <!-- 统计卡片 -->
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <NCard :title="t('dashboard.deviceCount')" size="small">
                <div class="flex items-baseline gap-2">
                    <span class="text-2xl font-bold">{{ totalCount }}</span>
                    <span class="text-xs text-gray-400">{{ t('dashboard.onlineCount') }} {{ onlineCount }}</span>
                </div>
                <NProgress :percentage="onlineRate"
                    :color="onlineRate === 100 ? '#18a058' : onlineRate > 50 ? '#f0a020' : '#d03050'" :height="4"
                    :border-radius="2" class="mt-2" />
            </NCard>

            <NCard :title="t('dashboard.onlineCount')" size="small">
                <NStatistic :value="onlineCount">
                    <template #suffix>
                        <span class="text-xs text-gray-400">/ {{ totalCount }}</span>
                    </template>
                </NStatistic>
            </NCard>

            <NCard :title="t('dashboard.sceneCount')" size="small">
                <NStatistic :value="sceneCount">
                    <template #suffix>
                        <span class="text-xs text-gray-400">· {{ enabledSceneCount }}
                            {{ t('dashboard.enabledScenes') }}</span>
                    </template>
                </NStatistic>
            </NCard>

            <NCard :title="t('dashboard.homeStatus')" size="small">
                <div class="flex items-center h-full">
                    <NTag :type="rateTagType" size="medium">
                        {{ totalCount === 0 ? '—' : `${onlineRate}% ${t('dashboard.onlineRate')}` }}
                    </NTag>
                </div>
            </NCard>
        </div>

        <!-- 快捷操作 -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <!-- 场景快捷执行 -->
            <NCard :title="t('dashboard.quickActions')" size="small">
                <NSpin :show="!scenes.loaded">
                    <div v-if="enabledScenes.length === 0" class="text-sm text-gray-400 py-6 text-center">
                        {{ t('scenes.createFirst') }}
                    </div>
                    <div v-else class="space-y-1">
                        <div v-for="s in enabledScenes" :key="s.id"
                            class="flex items-center justify-between gap-2 py-1.5 px-2 rounded hover:bg-gray-50 dark:hover:bg-[#2a2a2a] transition-colors">
                            <div class="flex items-center gap-2 min-w-0">
                                <img v-if="isUrlIcon(s.icon)" :src="s.icon" class="w-6 h-6 object-contain shrink-0"
                                    alt="" />
                                <span v-else class="text-lg shrink-0">{{ s.icon }}</span>
                                <span class="text-sm truncate">{{ s.name }}</span>
                                <span class="text-xs text-gray-400 shrink-0">{{ s.deviceIds.length }}
                                    {{ t('devices.title') }}</span>
                            </div>
                            <NButton size="tiny" secondary :loading="scenes.runningId === s.id" @click="runScene(s.id)">
                                {{ t('scenes.run') }}
                            </NButton>
                        </div>
                    </div>
                </NSpin>
            </NCard>

            <!-- 设备快速开关 -->
            <NCard :title="t('dashboard.quickToggle')" size="small">
                <NSpin :show="device.list === null">
                    <div v-if="quickDevices.length === 0" class="text-sm text-gray-400 py-6 text-center">
                        {{ t('devices.empty') }}
                    </div>
                    <div v-else class="space-y-1">
                        <div v-for="d in quickDevices" :key="d.did"
                            class="flex items-center justify-between gap-2 py-1.5 px-2 rounded hover:bg-gray-50 dark:hover:bg-[#2a2a2a] transition-colors">
                            <div class="flex items-center gap-2 min-w-0">
                                <span class="text-sm truncate">{{ d.name }}</span>
                                <span class="text-xs text-gray-400 shrink-0">{{ d.room }}</span>
                            </div>
                            <NSwitch :value="powerOn(d)" :disabled="device.isBusy(d.did)" size="small" @update:value="(v: boolean) => setPower(d, v)" />
                        </div>
                    </div>
                </NSpin>
            </NCard>
        </div>
    </div>
</template>
