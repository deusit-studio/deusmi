import type { RouteRecordRaw } from 'vue-router';
import { LOGIN_PATH } from '../constant';

export const baseRoutes: RouteRecordRaw[] = [
    {
        path: LOGIN_PATH,
        name: 'Login',
        component: () => import('@/views/login/index.vue'),
        meta: { title: '登录', hidden: true, layout: false },
    },
];