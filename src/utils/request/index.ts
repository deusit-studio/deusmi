import type { AxiosInstance, AxiosRequestConfig, AxiosResponse } from 'axios'
import { isAxiosError } from 'axios'
import isString from 'lodash/isString'
import merge from 'lodash/merge'
import { stringify } from 'qs'
import { fetch as tauriHttpFetch } from '@tauri-apps/plugin-http'
import { isTauri } from '@/utils/env'

import { ContentTypeEnum } from '@/config/request'
import { i18n } from '@/locales'
import { useLicenseStore } from '@/stores/modules/license'
import { useSettingStore } from '@/stores/modules/setting'

import { version } from '../../../package.json'

import { VAxios } from './Axios'
import type { AxiosTransform, CreateAxiosOptions } from './AxiosTransform'
import { message } from './feedback'
import { formatRequestDate, joinTimestamp, setObjToUrlParams } from './utils'

const env = import.meta.env.MODE || 'development'

// mock 模式或未开直连代理时不配 host，走本地 Mock / Vite 代理
const host = env === 'mock' || import.meta.env.VITE_IS_REQUEST_PROXY !== 'true' ? '' : import.meta.env.VITE_API_URL

/** 语法糖：带命名参数的 i18n */
const t = (key: string, named?: Record<string, unknown>): string => named ? i18n.global.t(key, named) : i18n.global.t(key)

// ====================================================================
// Axios 错误码 -> i18n key
// ====================================================================
const AXIOS_ERROR_CODE_KEY: Record<string, string> = {
    ERR_NETWORK: 'http.networkError',
    ECONNABORTED: 'http.timeout',
    ETIMEDOUT: 'http.timeout',
    ERR_CANCELED: 'http.canceled',
    ERR_FR_TOO_MANY_REDIRECTS: 'http.tooManyRedirects',
    ERR_DEPRECATED: 'http.requestError',
    ERR_BAD_REQUEST: 'http.requestError',
    ERR_BAD_RESPONSE: 'http.serverError',
}

// ====================================================================
// 统一错误提示（HTTP 状态码 / 网络异常），重试耗尽后调用一次
// ====================================================================
function showErrorMessage(error: unknown): void {
    let text = t('http.networkError')

    if (isAxiosError(error)) {
        const status = error.response?.status
        const code = error.code as string | undefined

        if (status) {
            // 1. HTTP 状态码
            const key = `http.status.${status}`
            text = i18n.global.te(key)
                ? t(key)
                : t('http.unknownStatus', { status })
        }
        else if (code && AXIOS_ERROR_CODE_KEY[code]) {
            // 2. Axios 错误码（覆盖 Network Error / 超时 / 取消 等）
            text = t(AXIOS_ERROR_CODE_KEY[code])
        }
        else if (error.message) {
            // 3. 兜底：用原始 message（仅当上面都识别不出）
            text = error.message
        }

        // 用户主动取消 / 重复请求自动取消，静默处理不弹错
        if (code === 'ERR_CANCELED') return
    }
    else if (error instanceof Error && error.message) {
        text = error.message
    }

    message.error(text)
}

// ====================================================================
// 数据处理
// ====================================================================
const transform: AxiosTransform = {
    // ----------------------------------------------------------------
    // 响应剥壳
    // ----------------------------------------------------------------
    transformRequestHook: (res, options) => {
        const { isTransformResponse, isReturnNativeResponse } = options

        // 204 无内容直接返回
        const method = res.config.method?.toLowerCase()
        if (res.status === 204 && ['put', 'patch', 'delete'].includes(method ?? '')) {
            return res
        }

        if (isReturnNativeResponse) return res
        if (!isTransformResponse) return res.data

        const { data } = res
        if (!data) throw new Error(t('http.requestError'))

        const { code } = data
        if (code === 0) return data.data

        // 业务错误：优先用后端 message，否则本地翻译兜底
        const bizMsg
            = (data as Recordable)?.message ?? (data as Recordable)?.msg
        const errorMsg = bizMsg || t('http.businessError', { code })
        message.error(errorMsg)
        throw new Error(errorMsg)
    },

    // ----------------------------------------------------------------
    // 请求前处理 URL / params
    // ----------------------------------------------------------------
    beforeRequestHook: (config, options) => {
        const {
            apiUrl,
            isJoinPrefix,
            urlPrefix,
            joinParamsToUrl,
            formatDate,
            joinTime = true,
        } = options

        // 接口前缀
        if (isJoinPrefix && urlPrefix && isString(urlPrefix)) {
            config.url = `${urlPrefix}${config.url}`
        }

        // baseUrl
        if (apiUrl && isString(apiUrl)) {
            config.url = `${apiUrl}${config.url}`
        }

        const params = config.params || {}
        const data = config.data || false

        if (formatDate && data && !isString(data)) {
            formatRequestDate(data)
        }

        if (config.method?.toUpperCase() === 'GET') {
            if (!isString(params)) {
                // GET 加时间戳避免缓存
                config.params = Object.assign(params || {}, joinTimestamp(joinTime, false))
            }
            else {
                // restful 风格
                config.url = `${config.url + params}${joinTimestamp(joinTime, true)}`
                config.params = undefined
            }
        }
        else if (!isString(params)) {
            if (formatDate) formatRequestDate(params)

            if (
                Reflect.has(config, 'data')
                && config.data
                && (Object.keys(config.data).length > 0 || data instanceof FormData)
            ) {
                config.data = data
                config.params = params
            }
            else {
                // 非 GET 请求没有 data，把 params 当 data
                config.data = params
                config.params = undefined
            }

            if (joinParamsToUrl) {
                config.url = setObjToUrlParams(config.url as string, {
                    ...config.params,
                    ...config.data,
                })
            }
        }
        else {
            // restful 风格
            config.url += params
            config.params = undefined
        }

        return config
    },

    // ----------------------------------------------------------------
    // 请求拦截器：License-Code + 版本号 + 语言
    // ----------------------------------------------------------------
    requestInterceptors: (config) => {
        const licenseStore = useLicenseStore()
        const settingStore = useSettingStore()

        const licenseCode = licenseStore.code ?? ''
        const lang = settingStore.currentLanguage

        const cfg = config as Recordable
        cfg.headers = {
            ...(cfg.headers || {}),
            // 应用当前语言（后端可用于返回对应语言的 message）
            'X-App-Language': lang,
            // 应用版本号（后端灰度、兼容性判断）
            'X-App-Version': version,
        }

        if (licenseCode) {
            cfg.headers['X-License-Code'] = licenseCode
        }

        return config
    },

    // ----------------------------------------------------------------
    // 响应拦截器（原样返回）
    // ----------------------------------------------------------------
    responseInterceptors: (res) => res,

    // ----------------------------------------------------------------
    // 响应错误处理 + 重试
    // ----------------------------------------------------------------
    responseInterceptorsCatch: (error: any, instance: AxiosInstance) => {
        const { config } = error

        if (!config || !config.requestOptions.retry) {
            showErrorMessage(error)
            return Promise.reject(error)
        }

        config.retryCount = config.retryCount || 0

        if (config.retryCount >= config.requestOptions.retry.count) {
            showErrorMessage(error)
            return Promise.reject(error)
        }

        config.retryCount += 1

        const delay = config.requestOptions.retry.delay || 1000
        const backoff = new Promise((resolve) => {
            setTimeout(() => {
                resolve(config)
            }, delay)
        })

        config.headers = { ...config.headers, 'Content-Type': ContentTypeEnum.Json }
        return backoff.then((cfg) => instance.request(cfg as AxiosRequestConfig))
    },
}

// ====================================================================
// Tauri 桌面环境：axios adapter —— 经 @tauri-apps/plugin-http（Rust reqwest 后端）发请求，
// 绕过 WebView2 的跨域限制（与 Xiaomi 传输层 transport.ts 同一机制）。
// 浏览器环境仍走默认 xhr/fetch adapter + Vite 代理。
// ====================================================================
async function tauriAdapter(config: AxiosRequestConfig): Promise<AxiosResponse> {
    const headers: Record<string, string> = {};
    const h = config.headers as Record<string, unknown> | { forEach?: (cb: (v: unknown, k: string) => void) => void } | undefined;
    if (h) {
        if (typeof h.forEach === 'function') {
            h.forEach((value: unknown, key: string) => { headers[key] = String(value); });
        } else {
            for (const [k, v] of Object.entries(h)) {
                if (v !== undefined && v !== null) headers[k] = String(v);
            }
        }
    }

    const body = config.data == null
        ? null
        : typeof config.data === 'string'
            ? config.data
            : JSON.stringify(config.data);

    // 自定义 adapter 不会像 xhr/fetch adapter 那样自动序列化 params，需手动拼进 URL
    let url = config.url || '';
    if (config.params && Object.keys(config.params).length > 0) {
        const qs = stringify(config.params, { arrayFormat: 'brackets' });
        url = `${url}${url.includes('?') ? '&' : '?'}${qs}`;
    }

    const res = await tauriHttpFetch(url, {
        method: (config.method || 'GET').toUpperCase(),
        headers: { ...headers, Origin: '' },
        body: body ?? undefined,
    });

    const respHeaders: Record<string, string> = {};
    res.headers.forEach((v, k) => (respHeaders[k] = v));
    const bodyText = await res.text();
    let data: unknown = bodyText;
    try { data = JSON.parse(bodyText); } catch { /* 非 JSON 响应原样返回 */ }

    return { data, status: res.status, statusText: res.statusText, headers: respHeaders, config, request: {} } as AxiosResponse;
}

// ====================================================================
// 创建 Axios 实例
// ====================================================================
function createAxios(opt?: Partial<CreateAxiosOptions>): VAxios {
    return new VAxios(
        merge(
            <CreateAxiosOptions>{
                authenticationScheme: '',
                timeout: 10 * 1000,
                withCredentials: false,
                headers: { 'Content-Type': ContentTypeEnum.Json },
                adapter: isTauri ? (tauriAdapter as unknown as AxiosRequestConfig['adapter']) : undefined,
                transform,
                requestOptions: {
                    apiUrl: host,
                    isJoinPrefix: true,
                    urlPrefix: import.meta.env.VITE_API_URL_PREFIX,
                    isReturnNativeResponse: false,
                    isTransformResponse: true,
                    joinParamsToUrl: false,
                    formatDate: true,
                    joinTime: true,
                    ignoreCancelToken: true,
                    withToken: true,
                    retry: {
                        count: 3,
                        delay: 1000,
                    },
                },
            },
            opt || {},
        ),
    )
}

export const request = createAxios()