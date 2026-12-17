// src/mock/menu.ts
import Mock from 'mockjs'
import type { MockMethod } from 'vite-plugin-mock'

/** vite-plugin-mock 的 response 回调参数 */
interface MockRequest {
    url: Record<string, any>
    body: Record<string, any>
    query: Record<string, any>
    headers: Record<string, unknown>
}

/** 由请求头里的激活码推断授权等级（与 api/license.ts 的规则保持一致） */
function resolveLevel(headers: Record<string, unknown>): 'free' | 'pro' {
    const code = String(headers['x-license-code'] ?? '').trim()
    if (!code || code === 'EXPIRED-CODE-XXXX') return 'free'
    return 'pro'
}

export default [
    {
        url: '/api/deusmi/menu/list',
        method: 'get',
        timeout: 300,
        response: ({ headers }: MockRequest) => {
            const level = resolveLevel(headers)
            const isFree = level === 'free'

            return {
                code: 0,
                data: [{
                    path: '/vip',
                    name: 'Vip',
                    component: isFree ? '/vip/locked' : '/vip/index',
                    meta: {
                        title: { 'zh-CN': '会员中心', 'en-US': 'VIP' },
                        icon: 'mdi:crown',
                    },
                    children: isFree ? [] : [
                        {
                            path: 'recharge',
                            name: 'VipRecharge',
                            component: '/vip/recharge',
                            meta: {
                                title: { 'zh-CN': '会员充值', 'en-US': 'Recharge' },
                                icon: 'mdi:cash',
                            },
                        },
                        {
                            path: 'history',
                            name: 'VipHistory',
                            component: '/vip/history',
                            meta: {
                                title: { 'zh-CN': '消费记录', 'en-US': 'History' },
                                icon: 'mdi:history',
                            },
                        },
                    ],
                },
                {
                    path: '/vip1',
                    name: 'Vip1',
                    component: isFree ? '/vip/locked' : '/vip/index',
                    meta: {
                        title: { 'zh-CN': '会员中心1', 'en-US': 'VIP' },
                        icon: 'mdi:crown',
                    },
                    children: isFree ? [] : [
                        {
                            path: 'recharge',
                            name: 'VipRecharge',
                            component: '/vip/recharge',
                            meta: {
                                title: { 'zh-CN': '会员充值', 'en-US': 'Recharge' },
                                icon: 'mdi:cash',
                            },
                        },
                        {
                            path: 'history',
                            name: 'VipHistory',
                            component: '/vip/history',
                            meta: {
                                title: { 'zh-CN': '消费记录', 'en-US': 'History' },
                                icon: 'mdi:history',
                            },
                        },
                    ],
                },
                {
                    path: '/vip2',
                    name: 'Vip2',
                    component: isFree ? '/vip/locked' : '/vip/index',
                    meta: {
                        title: { 'zh-CN': '会员中心2', 'en-US': 'VIP' },
                        icon: 'mdi:crown',
                    },
                    children: isFree ? [] : [
                        {
                            path: 'recharge',
                            name: 'VipRecharge',
                            component: '/vip/recharge',
                            meta: {
                                title: { 'zh-CN': '会员充值', 'en-US': 'Recharge' },
                                icon: 'mdi:cash',
                            },
                        },
                        {
                            path: 'history',
                            name: 'VipHistory',
                            component: '/vip/history',
                            meta: {
                                title: { 'zh-CN': '消费记录', 'en-US': 'History' },
                                icon: 'mdi:history',
                            },
                        },
                    ],
                }],
            }
        },
    },
] as MockMethod[]