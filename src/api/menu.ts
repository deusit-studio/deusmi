import type { MenuItem } from '@/router/helper/transform';
import { request } from '@/utils/request';

/** 根据当前激活码返回可访问的菜单（请求头会自动带上 License-Code） */
export async function menuList(): Promise<MenuItem[]> {
    return request.get<MenuItem[]>({ url: '/deusmi/menu/list' });
}