import type { Router } from 'vue-router';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { isTauri } from '@/utils/env';
import { LOGIN_PATH } from '@/router/constant';
import { buildRoutes, isRoutesReady, resetRoutes } from '@/router/helper/menu';

const WHITE_LIST = [LOGIN_PATH, '/404', '/500'];

export function setupAuthGuard(router: Router) {
    router.beforeEach(async (to) => {
        const authStore = useAuthStore();

        // 没登录跳转到登录
        if (!authStore.isLoggedIn) {
            if (WHITE_LIST.includes(to.path)) return true;
            //return { path: LOGIN_PATH, query: { redirect: to.fullPath } };
        }

        // Tauri 登录窗口：即使已有会话也允许停留在 /login（用于切换账号/重新登录），
        // 仅主窗口在已登录时把 /login 重定向回首页。
        if (to.path === LOGIN_PATH) {
            if (isTauri && getCurrentWindow().label === 'login') return true;
            return { path: '/' };
        }

        // 刷新后 profile 会丢失：从已有 session 恢复，而不是用空凭据重新 login()
        if (!authStore.profile) {
            try {
                await authStore.restoreProfile();
            } catch {
                authStore.reauth();
                return { path: LOGIN_PATH, query: { redirect: to.fullPath } };
            }
        }

        if (!isRoutesReady()) {
            try {
                await buildRoutes();
            } catch {
                // 动态路由构建失败（如菜单接口异常）不等于登录失效：
                // 不清空会话，仅重置动态路由并继续导航，靠本地静态路由兜底。
                resetRoutes();
            }
            return { ...to, replace: true };
        }

        return true;
    });
}
