import type { Router } from 'vue-router';
import { setupProgressGuard } from './progress';
import { setupAuthGuard } from './auth';

/**
 * 注册所有全局路由守卫。
 * 顺序即执行顺序：progress 最先，保证任何导航都有进度条。
 */
export function setupRouterGuards(router: Router) {
    setupProgressGuard(router);
    setupAuthGuard(router);
}