import type { RouteRecordRaw } from 'vue-router';

import { LAYOUT } from '@/utils/route/constant';

export default [{
    path: '/',
    component: LAYOUT,
    redirect: '/dashboard',
    children: [{
        path: 'dashboard',
        name: 'dashboard',
        component: () => import('@/views/dashboard.vue'),
        meta: {
            title: {
                zh_CN: '仪表盘',
                en_US: 'Dashboard',
            },
        },
    }],
}
] satisfies RouteRecordRaw[];
