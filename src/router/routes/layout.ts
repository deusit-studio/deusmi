import type { RouteRecordRaw } from 'vue-router';
import { NOTFOUND_NAME } from '../constant';

export const layoutRoutes: RouteRecordRaw[] = [
    {
        path: 'dashboard',
        name: 'Dashboard',
        component: () => import('@/views/dashboard.vue'),
        meta: { title: { 'zh-CN': '仪表盘', 'en-US': 'Dashboard' }, icon: 'mdi:monitor-dashboard', affix: true, fullPath: '/dashboard', sort: 0 },
    },
    {
        path: 'devices',
        name: 'Devices',
        component: () => import('@/views/devices.vue'),
        meta: { title: { 'zh-CN': '设备列表', 'en-US': 'Devices' }, icon: 'mdi:devices', fullPath: '/devices', sort: 1 },
    },
    {
        path: 'scenes',
        name: 'Scenes',
        component: () => import('@/views/scenes.vue'),
        meta: { title: { 'zh-CN': '场景管理', 'en-US': 'Scenes' }, icon: 'mdi:cube-scan', fullPath: '/scenes', sort: 2 },
    },
    {
        path: 'packet',
        name: 'Packet',
        component: () => import('@/views/packet.vue'),
        meta: { title: { 'zh-CN': '调试接口', 'en-US': 'Debug API' }, icon: 'mdi:api', fullPath: '/packet', sort: 3 },
    },
    // 底部固定菜单（通知 / 设置）：常驻路由，bottom 标记为侧边栏底部菜单
    {
        path: 'notifications',
        name: 'Notifications',
        component: () => import('@/views/notifications.vue'),
        meta: { title: { 'zh-CN': '通知', 'en-US': 'Notifications' }, icon: 'mdi:bell-outline', bottom: true, fullPath: '/notifications', sort: 1 },
    },
    {
        path: 'settings',
        name: 'Settings',
        component: () => import('@/views/settings.vue'),
        meta: { title: { 'zh-CN': '设置', 'en-US': 'Settings' }, icon: 'line-md:cog-loop', bottom: true, fullPath: '/settings', sort: 99 },
    },
    {
        path: '/404',
        name: NOTFOUND_NAME,
        component: () => import('@/views/result/404.vue'),
        meta: { hidden: true, layout: false },
    },
    {
        path: '/500',
        name: 'ServerError',
        component: () => import('@/views/result/500.vue'),
        meta: { hidden: true, layout: false },
    },
    {
        path: '/:pathMatch(.*)*',
        component: () => import('@/views/result/404.vue'),
        meta: { hidden: true, layout: false },
    },
];