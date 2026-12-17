import { ref } from 'vue';
import { WebviewWindow } from '@tauri-apps/api/webviewWindow';
import { isTauri } from '@/utils/env';
import { useAuthStore } from '@/stores/modules/auth';
import { useI18n } from '@/composables/useI18n';

/**
 * 登录入口统一分发：
 * - Web：打开登录弹窗（LoginModal）；
 * - Tauri：打开独立登录窗口（加载 /#/login）。
 *
 * `visible` 为模块级单例，供 App.vue 与任意入口组件共享同一份弹窗状态。
 */
const visible = ref(false);

export function useLogin() {
    const { t } = useI18n();
    const auth = useAuthStore();

    async function openLoginWindow() {
        if (!isTauri) return;

        const existing = await WebviewWindow.getByLabel('login');
        if (existing) {
            // 已存在则聚焦，避免重复创建
            try {
                await existing.setFocus();
            } catch {
                /* 忽略聚焦失败，窗口仍可交互 */
            }
            return;
        }

        const win = new WebviewWindow('login', {
            url: '/#/login',
            title: t('login.title'),
            width: 480,
            height: 640,
            resizable: false,
            center: true,
            decorations: true,
        });

        // 登录窗口关闭后刷新主窗口会话（localStorage 在 Tauri 多窗口间同源共享）
        win.once('tauri://destroyed', () => {
            auth.refreshSession();
        });
    }

    function open() {
        if (isTauri) {
            openLoginWindow();
        } else {
            visible.value = true;
        }
    }

    function close() {
        visible.value = false;
    }

    return { visible, open, close, openLoginWindow };
}