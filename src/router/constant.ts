export const ROUTE_ROOT_NAME = 'Root';
export const NOTFOUND_NAME = 'NotFoundPage';
export const ERROR_NAME = 'ServerError';

export const HOME_PATH = '/dashboard';
export const LOGIN_PATH = '/login';
export const NOTFOUND_PATH = '/404';
export const ERROR_PATH = '/500';


export const LAYOUT = () => import('@/layouts/index.vue');
export const BLANK_LAYOUT = () => import('@/layouts/blank.vue');
export const IFRAME = () => import('@/layouts/components/FrameBlank.vue');
export const NOTFOUND_COMPONENT = () => import('@/views/result/404.vue');
export const ERROR_COMPONENT = () => import('@/views/result/500.vue');