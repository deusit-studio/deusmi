import type { Router } from 'vue-router';

export function setupProgressGuard(router: Router) {
    router.beforeEach(() => { window.$loadingBar.start(); });
    router.afterEach(() => { window.$loadingBar.finish(); });
    router.onError(() => { window.$loadingBar.error(); });
}
