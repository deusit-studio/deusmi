/* eslint-disable simple-import-sort/imports */
import { createApp } from "vue";
import { i18n, initLanguage } from './locales';
import { setupNaiveDiscreteApi } from '@/utils/naiveTools'
import { isTauri, isDev, deviceId } from '@/utils/env';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { fetch as tauriFetch } from '@tauri-apps/plugin-http';
import { createMiotClient } from '@deusmi/miot';
import { useSettingStore } from '@/stores/modules/setting';
import { useAuthStore } from '@/stores/modules/auth';

import App from "./App.vue";
import router from './router';
import { store } from './stores';

import 'virtual:uno.css'
import '@/assets/main.css'

const app = createApp(App);
app.use(store);
app.use(i18n);

// 初始化自包含的 miot 客户端，并把 Pinia 状态持续同步进去（store 是适配层，客户端是执行层）
{
    const setting = useSettingStore();
    const auth = useAuthStore();
    const client = createMiotClient({
        deviceId: deviceId || setting.deviceId,
        machineCode: setting.region.machineCode,
        newDomain: auth.session?.newDomain !== false,
        tauriFetch: isTauri ? tauriFetch : undefined,
        useViteProxy: isDev,
    });
    // 初始同步一次：把持久化恢复的 session.credential 灌进客户端（后续由 store 的 action 显式同步）
    client.credential = auth.session?.credential ?? {};
}

// 语言初始化 → 离散 API（含 $loadingBar）必须早于路由注册，
// 否则首次导航时守卫访问 window.$loadingBar 还是 undefined。
await initLanguage();
setupNaiveDiscreteApi()

app.use(router);
app.mount("#app");

// 首屏就绪后淡出启动屏（Web / Tauri 通用）；transitionend + 兜底定时器双保险移除
function hideSplash() {
    const splash = document.getElementById('splash');
    if (!splash) return;
    splash.classList.add('splash-hide');
    const done = () => splash.remove();
    splash.addEventListener('transitionend', done, { once: true });
    setTimeout(done, 500);
}
router.isReady().then(hideSplash, hideSplash);
// 兜底：极端情况下路由始终未就绪，也不让启动屏一直挡住界面
setTimeout(hideSplash, 5000);

// Tauri：主窗口初始为隐藏（tauri.conf.json 的 visible:false），
// 等 DOM 挂载完成（启动屏已就绪、无白屏）再显示。
if (isTauri) {
    getCurrentWindow().show();
}