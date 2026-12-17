import type { RouteRecordRaw } from 'vue-router';
import { resolveComponent } from './component';

/** 后端下发的菜单节点 */
export interface MenuItem {
    path: string;
    name: string;
    component?: string;
    redirect?: string;
    /** 排序值，越小越靠前（本地路由与接口菜单统一按此排序） */
    sort?: number;
    meta?: {
        title?: string;
        icon?: string;
        hidden?: boolean;
        /** true = 固定在侧边栏底部（如通知 / 设置），不入主菜单 */
        bottom?: boolean;
        affix?: boolean;
        keepAlive?: boolean;
        /** true（默认）= 挂 Layout 下；false = 独立页面 */
        layout?: boolean;
        /** 运行时由 transform 注入的完整路径 */
        fullPath?: string;
        [key: string]: any;
    };
    children?: MenuItem[];
}

const joinPath = (parent: string, child: string): string => {
    if (child.startsWith('/')) return child;
    if (!parent || parent === '/') return `/${child}`;
    return `${parent.replace(/\/$/, '')}/${child}`;
};

function menuToRoute(menu: MenuItem, parentPath = ''): RouteRecordRaw {
    const fullPath = joinPath(parentPath, menu.path);
    return {
        path: menu.path,
        name: menu.name,
        component: resolveComponent(menu.component),
        redirect: menu.redirect,
        meta: { ...menu.meta, fullPath },
        children: menu.children?.map((c) => menuToRoute(c, fullPath)),
    } as RouteRecordRaw;
}

/**
 * 按 layout 字段把菜单分成两组。
 * 注意：layout 只对顶层有效；子路由一律跟随父级。
 */
export function splitByLayout(menus: MenuItem[]) {
    const layoutRoutes: RouteRecordRaw[] = [];
    const standaloneRoutes: RouteRecordRaw[] = [];

    for (const m of menus) {
        const route = menuToRoute(m);
        if (m.meta?.layout === false) {
            standaloneRoutes.push(route);
        } else {
            layoutRoutes.push(route);
        }
    }
    return { layoutRoutes, standaloneRoutes };
}

/**
 * 把本地静态路由（routes 下的 layoutRoutes）转成菜单项，
 * 用于与接口菜单合并展示。meta.sort 会被提升为顶层的 sort。
 */
export function routeToMenu(route: RouteRecordRaw): MenuItem {
    const meta: Record<string, any> = { ...(route.meta as Record<string, any>) };
    const sort = meta.sort;
    delete meta.sort;
    return {
        path: route.path,
        name: route.name as string,
        ...(typeof sort === 'number' ? { sort } : {}),
        meta,
        children: route.children?.map((c) => routeToMenu(c)),
    };
}

/** 递归排序：按 sort 升序，无 sort 的排最后（保持原有顺序） */
export function sortMenus(list: MenuItem[]): MenuItem[] {
    return [...list]
        .map((m) => (m.children?.length ? { ...m, children: sortMenus(m.children) } : m))
        .sort((a, b) => (a.sort ?? Number.MAX_SAFE_INTEGER) - (b.sort ?? Number.MAX_SAFE_INTEGER));
}