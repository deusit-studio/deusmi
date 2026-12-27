<template>
    <NLayoutHeader class="flex items-center justify-between p-2 select-none flex-shrink-0" data-tauri-drag-region bordered>
        <!-- 左侧: Logo + 名称 + 下拉菜单 -->
        <div class="flex items-center gap-2" data-tauri-drag-region>
            <logo-dropdown />
            <NTooltip>
                <template #trigger>
                    <NButton class="px-[6px]" size="small" quaternary>
                        <span class="i-line-md:plus" />
                    </NButton>
                </template>
                新建
            </NTooltip>
            <SidebarCollapse />
            <NSelect
                v-if="authStore.isLoggedIn"
                :value="homeStore.currentHomeId"
                :options="homeOptions"
                size="small"
                :clearable="false"
                class="w-40"
                :placeholder="t('devices.switchHome')"
                @update:value="onSwitchHome"
            />
            <div v-if="homeStore.currentHome?.city_env_info" class="flex items-center gap-2 rounded-sm px-3" :style="{ backgroundImage: `url(${weatherBg})`, backgroundRepeat: 'repeat', backgroundSize: '100%' }">
                <span>{{ homeStore.currentHome.city_env_info.city_name }}</span>
                <span class="text-slate-300 dark:text-slate-400">·</span>
                <span>{{ homeStore.currentHome.city_env_info.weather }}</span>
                <img :src="String(homeStore.currentHome.city_env_info.is_daytime=='true'?homeStore.currentHome.city_env_info.front_icon_rise:homeStore.currentHome.city_env_info.front_icon_set)" class="w-7 h-7" />
                <span>{{ homeStore.currentHome.city_env_info.temp }}°</span>
                <div class="h-4 w-px bg-slate-400 dark:bg-white/40" />
                <n-time :time="Number(homeStore.currentHome.city_env_info.sunrise_time)" format="HH:mm" unix />
                <span class="i-mdi:weather-sunset" />
                <n-time :time="Number(homeStore.currentHome.city_env_info.sunset_time)" format="HH:mm" unix />
            </div>
        </div>

        <!-- 中间: 拖拽区域 -->
        <div class="flex-1 self-stretch" data-tauri-drag-region></div>

        <!-- 右侧: 窗口控制按钮 -->
        <div class="flex items-center h-full gap-1" v-if="isTauri || 1">
            <NButton class="px-[6px]" size="small" title="最小化" quaternary @click="minimize">
                <span class="i-mdi:window-minimize" />
            </NButton>
            <NButton class="px-[6px]" size="small" title="还原" quaternary @click="restore" v-if="isMaximized">
                <span class="i-mdi:window-restore" />
            </NButton>
            <NButton class="px-[6px]" size="small" title="最大化" quaternary @click="maximize" v-else>
                <span class="i-mdi:window-maximize" />
            </NButton>
            <NButton class="px-[6px] hover:![--n-color-hover:#E88080] hover:![--n-text-color-hover:#fff] " size="small" title="关闭" :quaternary="true" @click="close" >
                <span class="i-mdi:window-close" />
            </NButton>
        </div>
    </NLayoutHeader>
</template>
<script setup lang="ts">
import { computed, h, type VNode } from 'vue';
import { isTauri } from '@/utils/env'
import LogoDropdown from '../LogoDropdown.vue';
import SidebarCollapse from '../SidebarCollapse.vue';
import { useI18n } from '@/composables/useI18n';
import { useHomeStore } from '@/stores/modules/home';
import { useThemeStore } from '@/stores/modules/theme';
const { isMaximized, maximize, minimize, restore, close } = useWindowControls();

const { t } = useI18n();
const authStore = useAuthStore();
const homeStore = useHomeStore();
const themeStore = useThemeStore();

/** 天气卡片背景 */
const weatherBg = computed(() => {
    const c = homeStore.currentHome?.city_env_info;
    if (!c) return '';
    const key = `${themeStore.isDark ? 'dark' : 'light'}_${c.is_daytime=='false' ? 'set' : 'rise'}`;
    return String((c as Record<string, unknown>)[`wea_groud_${key}`] ?? '');
});

const homeOptions = computed(() =>
    homeStore.list.map((home) => ({
        label: home.name,
        value: home.id,
        render: ({ node }: { node: VNode }) => {
            const props = (node.props ?? {}) as Record<string, unknown>;
            return h(node.type as string, props, [
                home.id === homeStore.nearestHomeId ? h('span', { class: 'i-line-md:map-marker-alt-twotone-loop mr-1' }) : null,
                home.name,
            ]);
        },
    }))
);

function onSwitchHome(id: string) {
    homeStore.setHome(id);
}
</script>