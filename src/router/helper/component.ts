import type { RouteComponent } from 'vue-router';

/** 预收集所有页面组件（懒加载） */
const viewModules = import.meta.glob('/src/views/**/*.vue');

const normalize = (component: string): string => {
    let p = component.replace(/^\/+/, '');
    if (!p.endsWith('.vue')) p += '.vue';
    return `/src/views/${p}`;
};

const viewMap = new Map<string, () => Promise<any>>();
for (const [key, loader] of Object.entries(viewModules)) {
    viewMap.set(key, loader);
}

const ErrorPage = () => import('@/views/result/500.vue');
const Empty = { render: () => null };

export function resolveComponent(component?: string): RouteComponent {
    if (!component) return Empty as unknown as RouteComponent;
    return (viewMap.get(normalize(component)) ?? ErrorPage) as RouteComponent;
}