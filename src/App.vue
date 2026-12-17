<template>
    <NConfigProvider :theme="themeStore.naiveTheme" :theme-overrides="themeStore.themeOverrides" :locale="naiveLocale" :date-locale="naiveDateLocale">
        <router-view :key="settingStore.currentLanguage" />
        <LoginModal :show="loginVisible" @dismiss="closeLogin" />
    </NConfigProvider>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { getNaiveDateLocale, getNaiveLocale } from '@/locales'
import { watchSystemDark } from '@/utils/env'
import { injectColorVars } from '@/utils/color'
import { useThemeStore } from '@/stores/modules/theme'
import { useSettingStore } from '@/stores/modules/setting'
import { useAuthStore } from '@/stores/modules/auth'
import { useDeviceStore } from '@/stores/modules/device'
import { useAppShortcuts } from '@/composables/useAppShortcuts'
import { useLogin } from '@/composables/useLogin'
import { launchGo2Rtc } from '@/services/go2rtc'
import LoginModal from '@/components/common/LoginModal.vue'

const themeStore = useThemeStore()
const settingStore = useSettingStore()
const authStore = useAuthStore()
const homeStore = useHomeStore()
const deviceStore = useDeviceStore()
const { visible: loginVisible, close: closeLogin } = useLogin()

// ------- 设备ID 初始化 -------
settingStore.generateDeviceId()

const naiveLocale = computed(() => getNaiveLocale(settingStore.currentLanguage))
const naiveDateLocale = computed(() => getNaiveDateLocale(settingStore.currentLanguage))

// ------- 全局快捷键 -------
useAppShortcuts()
// ------- 优化窗口失焦 -------
useWindowBlur()

// ------- 登录成功后默认拉取底层数据（家庭/房间结构 + 个人资料） -------
// 监控登录态：isLoggedIn 变为 true（登录成功 / 跨窗口会话同步 / 刷新恢复）时拉取数据
watch(
    () => authStore.isLoggedIn,
    loggedIn => {
        if (!loggedIn) return
        authStore.restoreProfile().catch((e) => console.warn('[deusmi] load profile failed:', e))
        homeStore.load().catch((e) => console.warn('[deusmi] load home failed:', e))
        deviceStore.load().catch((e) => console.warn('[deusmi] load device failed:', e))
    },
    { immediate: true },
)

// ------- 系统暗色偏好监听 -------
const { isDark, currentColor } = storeToRefs(themeStore)
let offSystemDark: (() => void) | null = null

onMounted(() => {
    offSystemDark = watchSystemDark(dark => themeStore.setSystemDark(dark))
    // 启动内嵌 go2rtc（仅 Tauri 本地地址；退出时由 Rust 侧回收进程）
    launchGo2Rtc(settingStore.go2rtc.base)
})

onUnmounted(() => {
    offSystemDark?.()
    offSystemDark = null
})

// ------- DOM 同步：暗色类 + CSS 变量 -------
watch(
    [isDark, currentColor],
    ([dark, color]) => {
        document.documentElement.classList.toggle('dark', dark)
        injectColorVars(color, dark)
    },
    { immediate: true },
)
</script>