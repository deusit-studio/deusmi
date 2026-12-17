<template>
    <div class="p-6 space-y-4 ">
        <h1 class="text-xl font-semibold">{{ t('settings.title') }}</h1>

        <!-- 语言地区 -->
        <NCard :title="t('settings.languageRegion')" size="small">
            <div class="space-y-4">
                <!-- 语言 -->
                <div class="flex items-center gap-4">
                    <span class="text-sm w-20">{{ t('settings.language') }}</span>
                    <NSelect :value="setting.currentLanguage" :options="langOpts" @update:value="setting.setLanguage($event as SupportedLocale)" style="width: 180px" />
                </div>

                <!-- 地区 -->
                <div class="flex items-center gap-4">
                    <span class="text-sm w-20">{{ t('settings.region') }}</span>
                    <n-button type="primary" dashed @click="regionVisible = true">
                        <span>{{ setting.region.name }}</span>
                        <span class="ml-1 text-xs text-gray-400">({{ setting.region.machineCode.toUpperCase() || '' }})</span>
                    </n-button>
                </div>
                <NDivider class="!my-3"/>

                <!-- CN 接口版本切换 -->
                <div v-if="setting.region.machineCode === 'cn'">
                    <div class="flex items-center gap-4">
                        <span class="text-sm w-20">{{ t('settings.apiVersion') }}</span>
                        <NRadioGroup :value="auth?.session?.newDomain" @update:value="handleNewDomain($event)">
                            <NRadio :value="true">{{ t('settings.apiVersionNew') }}</NRadio>
                            <NRadio :value="false">{{ t('settings.apiVersionOld') }}</NRadio>
                        </NRadioGroup>
                    </div>
                </div>

                <!-- 服务器地址 -->
                <div class="flex items-center justify-between gap-4">
                    <span class="text-sm text-gray-500 dark:text-gray-400">{{ t('settings.serverUrl') }}</span>
                    <span class="text-xs text-gray-400 font-mono">{{ serverUrl }}</span>
                </div>
            </div>
        </NCard>

        <!-- 主题 -->
        <NCard :title="t('settings.theme')" size="small">
            <div class="space-y-3">
                <div class="flex items-center gap-4">
                    <span class="text-sm w-20">{{ t('settings.theme') }}</span>
                    <NSelect :value="theme.mode" :options="themeModeOpts" @update:value="theme.setMode($event as ThemeMode)" style="width: 160px" />
                </div>
                <div class="flex items-center gap-4">
                    <span class="text-sm w-20">{{ t('settings.accentColor') }}</span>
                    <div class="flex gap-2">
                        <!-- 预设色 -->
                        <NTooltip placement="bottom" v-for="preset in ACCENT_PRESETS" :key="preset.id" >
                            <template #trigger>
                                <button class="w-7 h-7 rounded-full border-2 transition-all cursor-pointer hover:scale-110" :class="theme.activeId === preset.id ? 'border-gray-800 dark:border-white scale-110' : 'border-transparent'" :style="{ backgroundColor: preset.color }" @click="theme.useAccent(preset.id)" />
                            </template>
                            {{ preset.label }}
                        </NTooltip>

                        <!-- 自定义颜色 -->
                        <NColorPicker :value="theme.currentColor" :show-alpha="false" :modes="['hex']" :swatches="ACCENT_PRESETS.map(preset => preset.color)" @update:value="handleCustomColorChange">
                            <template #trigger="{ onClick, ref: triggerRef }">
                                <span :ref="triggerRef" class="inline-flex">
                                    <NTooltip>
                                        <template #trigger>
                                            <NButton circle size="small" quaternary class="transition-all hover:scale-110" :class="{ 'scale-110': theme.isCustom }" :style="customBtnStyle" @click="onClick">
                                                <template #icon>
                                                    <Icon icon="mdi:palette" :color="customBtnIconColor" />
                                                </template>
                                            </NButton>
                                        </template>
                                        {{ t('settings.customColor') || 'Custom Color' }}
                                    </NTooltip>
                                </span>
                            </template>
                        </NColorPicker>
                    </div>
                </div>
            </div>
        </NCard>

        <!-- 通用 -->
        <NCard :title="t('settings.general')" size="small">
            <div class="space-y-3">
                <div class="flex items-center justify-between gap-4">
                    <div>
                        <div class="text-sm">{{ t('settings.switchSound') }}</div>
                        <div class="text-xs text-gray-400">{{ t('settings.switchSoundDesc') }}</div>
                    </div>
                    <NSwitch :value="setting.switchSound" @update:value="setting.setSwitchSound($event)" />
                </div>
            </div>
        </NCard>

        <NDivider class="!my-3"/>

        <!-- 账号 -->
        <NCard :title="t('settings.account')" size="small">
            <div class="space-y-3">
                <div class="flex items-center justify-between">
                    <span v-if="auth?.session" class="inline-flex items-center gap-2 text-sm">
                        <n-avatar :src="auth?.profile?.icon" round/>
                        <span>{{ auth?.profile?.nickName }}</span>
                        <span class="text-xs text-gray-400">({{ auth?.profile?.safePhone || auth?.profile?.safeEmail }})</span>
                    </span>
                    <span v-else class="text-sm text-gray-400">{{ t('settings.loginTip') }}</span>
                    <div class="flex gap-2">
                        <NButton v-if="auth.isLoggedIn" size="small" secondary @click="accountManagerVisible = true">
                            {{ t('settings.switchAccount') }}
                        </NButton>
                        <NButton v-if="!auth.isLoggedIn" size="small" type="primary" @click="openLogin">
                            {{ t('settings.login') }}
                        </NButton>
                        <NButton v-if="auth.isLoggedIn" size="small" secondary type="error" @click="handleLogout">
                            {{ t('settings.logout') }}
                        </NButton>
                    </div>
                </div>
            </div>
        </NCard>

        <!-- 关于 -->
        <NCard :title="t('settings.about')" size="small">
            <div class="flex items-center gap-4">
                <div class="w-14 h-14 rounded-2xl shrink-0 flex items-center justify-center border border-gray-200 dark:border-white/10 shadow-sm ">
                    <img src="/icon.svg" class="w-10 h-10" alt="DeusMi" />
                </div>
                <div class="flex-1 min-w-0">
                    <div class="flex items-center gap-2">
                        <span class="text-base font-semibold leading-none">{{ t('common.appName') }}</span>
                        <span class="text-xs px-1.5 py-0.5 rounded-md bg-gray-100 dark:bg-white/10 text-gray-500 dark:text-gray-400 font-mono">v{{ appVersion }}</span>
                    </div>
                    <div class="text-xs text-gray-400 mt-1.5">{{ t('settings.aboutDesc') }}</div>
                </div>
            </div>

            <NDivider class="!my-3"/>

            <div class="flex items-center justify-between gap-3">
                <div class="text-sm text-gray-500 dark:text-gray-400">
                    {{ t('settings.version') }} <span class="font-mono text-gray-700 dark:text-gray-200">{{ appVersion }}</span>
                    设备ID <span class="font-mono text-gray-700 dark:text-gray-200">{{ setting.deviceId }}</span>
                </div>
                <NButton size="small" secondary @click="handleCheckUpdate">
                    <template #icon>
                        <span class="i-mdi:cloud-refresh" />
                    </template>
                    {{ t('titlebar.checkUpdate') }}
                </NButton>
            </div>
        </NCard>

        <!-- 账号管理弹窗（切换 / 删除） -->
        <AccountModal v-model:show="accountManagerVisible" />

        <!-- 地区选择弹窗 -->
        <RegionModal v-model:show="regionVisible" @select="switchServer" />
    </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { NSelect, NCard, NDivider, NButton, NColorPicker, NSwitch, NRadioGroup, NRadio } from 'naive-ui';
import { useI18n } from '../composables/useI18n';
import { useLogin } from '../composables/useLogin';
import { useThemeStore } from '../stores/modules/theme';
import { languageiLst, type SupportedLocale } from '../locales';
import { useAuthStore } from '../stores/modules/auth';
import { getMiotClient, type ServerCountry } from '@deusmi/miot';
import { ACCENT_PRESETS } from '../config/color';
import { readableTextColor, type ThemeMode } from '../utils/color';
import { isTauri } from '../utils/env';
import { Icon } from '../utils/iconify';
import { version as appVersion } from '../../package.json';
import AccountModal from '../components/common/AccountModal.vue';
import RegionModal from '../components/common/RegionModal.vue';
const { t } = useI18n();
const theme = useThemeStore();
const auth = useAuthStore();
const setting = useSettingStore();
const serverUrl = computed(() => getMiotClient().serverUrl);

const themeModeOpts = computed(() => [
    { label: t('settings.themeLight'), value: 'light' },
    { label: t('settings.themeDark'), value: 'dark' },
    { label: t('settings.themeAuto'), value: 'auto' },
] as { label: string; value: string }[]);

const langOpts = languageiLst.map((item) => ({
    label: item.label as string,
    value: item.key as SupportedLocale,
}));

async function handleCheckUpdate() {
    try {
        if (!isTauri) {
            window.$message.info('Update check is only available in Tauri desktop app');
            return;
        }
        const { check } = await import('@tauri-apps/plugin-updater');
        const update = await check();
        if (update) {
            window.$message.success('New version available: ' + update.version);
            await update.downloadAndInstall();
        } else {
            window.$message.success('Already up to date');
        }
    } catch (e) {
        window.$message.error('Update check failed: ' + (e instanceof Error ? e.message : String(e)));
    }
}

const { open: openLogin } = useLogin();

// 账号管理弹窗开关
const accountManagerVisible = ref(false);

// 地区选择弹窗开关
const regionVisible = ref(false);

/** 切换服务器区域（内部会按 sid 变化决定是否静默换 serviceToken） */
async function switchServer(region: ServerCountry) {
    try {
        await auth.switchRegion(region);
    } catch (e) {
        window.$message.error(e instanceof Error ? e.message : String(e));
    }
}

async function handleNewDomain(value: boolean) {
    try {
        await auth.setNewDomain(value);
    } catch (e) {
        window.$message.error(e instanceof Error ? e.message : String(e));
    }
}

async function handleLogout() {
    await auth.logout();
    window.$message.success('Logged out');
}

// ---- 自定义颜色 ----
function handleCustomColorChange(value: string | null) {
    if (value) theme.useCustomColor(value);
}

/**
 * 自定义颜色按钮的背景色 —— 已选自定义色时显示该色；
 * 未选时给一个随主题变化的中性底色（亮色浅灰 / 暗色半透明白），
 * 让「空色块」在两种主题下都清晰可见，而不是完全透明。
 */
const customBtnBg = computed(() => {
    if (theme.isCustom) return theme.currentColor;
    return theme.isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.06)';
});

/**
 * 自定义按钮的图标颜色 —— 未选时为中性灰（亮/暗分别取值保证对比度）；
 * 已选时复用 color.ts 的 readableTextColor，取同色相、反转亮度，保证在自定义色上可见。
 */
const customBtnIconColor = computed(() => {
    if (!theme.isCustom) return theme.isDark ? '#aaa' : '#999';
    return readableTextColor(theme.currentColor);
});

/** 按钮动态样式：背景（自定义色 / 中性底）、图标色、选中描边 */
const customBtnStyle = computed(() => ({
    backgroundColor: customBtnBg.value,
    color: customBtnIconColor.value,
    border: theme.isCustom
        ? `2px solid ${theme.isDark ? '#fff' : '#333'}`
        : '2px solid transparent',
}));
</script>