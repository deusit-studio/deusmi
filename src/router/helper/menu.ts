import { computed, ref } from 'vue';
import router from '@/router';
import { ROUTE_ROOT_NAME } from '@/router/constant';
import { splitByLayout, routeToMenu, sortMenus, type MenuItem } from './transform';
import { layoutRoutes } from '@/router/routes/layout';
import { menuList } from '@/api/menu';

/** 已动态注册的路由名（模块级，非响应式） */
let addedNames: string[] = [];

/** 本地静态菜单（layout 下的固定路由，如首页），与接口菜单合并展示 */
const localMenus: MenuItem[] = layoutRoutes.map(routeToMenu);

/** 接口返回的菜单（响应式，供侧边栏使用） */
const menus = ref<MenuItem[]>([]);

/** 动态路由是否已构建 */
const ready = ref(false);

/** 侧边栏菜单：本地 + 接口合并，过滤隐藏项与底部项并按 sort 排序（响应式） */
export const sidebarMenus = computed<MenuItem[]>(() => {
    const filter = (list: MenuItem[]): MenuItem[] => list
        .filter((m) => !m.meta?.hidden && !m.meta?.bottom)
        .map((m) => ({ ...m, children: m.children ? filter(m.children) : undefined }));
    return sortMenus(filter([...localMenus, ...menus.value]));
});

/** 底部固定菜单（通知 / 设置）：layoutRoutes 中 bottom 标记的常驻项，与主菜单互斥；hidden 仍优先隐藏，纯静态无需响应式 */
export const bottomMenus: MenuItem[] = sortMenus(
    localMenus.filter((m) => m.meta?.bottom && !m.meta?.hidden)
);

/** 动态路由是否已就绪（供路由守卫判断） */
export function isRoutesReady(): boolean {
    return ready.value;
}

/** 拉取菜单、注册动态路由（激活码不同返回的菜单不同） */
export async function buildRoutes(): Promise<void> {
    if (ready.value) return;

    let list: MenuItem[] = [];
    try {
        list = await menuList();
    } catch (e) {
        // 回退到空动态菜单，仅用本地静态路由，避免守卫误判 reauth 清空刚登录的会话。
        console.warn('[deusmi] get menuList failed, fallback to static routes:', e);
        list = [];
    }
    menus.value = list;

    const { layoutRoutes, standaloneRoutes } = splitByLayout(list);
    const names: string[] = [];

    for (const route of layoutRoutes) {
        router.addRoute(ROUTE_ROOT_NAME, route);
        if (route.name) names.push(route.name as string);
    }
    for (const route of standaloneRoutes) {
        router.addRoute(route);
        if (route.name) names.push(route.name as string);
    }

    addedNames = names;
    ready.value = true;
}

/** 移除动态路由并清空菜单（登出 / 取消激活时调用） */
export function resetRoutes(): void {
    for (const name of addedNames) {
        if (router.hasRoute(name)) router.removeRoute(name);
    }
    addedNames = [];
    menus.value = [];
    ready.value = false;
}
