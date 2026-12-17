/**
 * 环境检测工具
 * 统一管理平台、模式、运行环境等判断
 */
import { isTauri as isTauriRuntime } from '@tauri-apps/api/core'
import { SHA256 } from 'crypto-es'

// ------- 构建模式 -------

/** 是否开发模式（vite dev） */
export const isDev: boolean = import.meta.env.DEV

/** 是否生产构建（vite build） */
export const isProd: boolean = import.meta.env.PROD

/** 当前模式，如 'development' / 'test' / 'release' / 'site' / 'mock' */
export const mode = (): string => import.meta.env.MODE

/** 是否 mock 模式 */
export const isMock: boolean = import.meta.env.MODE === 'mock'

// ------- 运行环境 -------

/** 是否在浏览器环境（有 window） */
export const isBrowser: boolean = typeof window !== 'undefined'

/**
 * 是否运行在 Tauri 环境（复用官方 @tauri-apps/api/core 实现，求值为布尔）
 */
export const isTauri: boolean = isTauriRuntime()

/** 是否纯 Web 环境（浏览器里直接跑，不在 Tauri 里） */
export const isWeb: boolean = isBrowser && !isTauri

// ------- 平台判断（仅在浏览器/Tauri 环境下有意义） -------

/** 用户代理字符串（SSR 安全） */
export const ua = (): string => typeof navigator !== 'undefined' ? navigator.userAgent : ''

/** 是否 macOS（含 iPad 伪装 Mac 的情况） */
export const isMac: boolean = /Mac|iPhone|iPad|iPod/i.test(ua())

/** 是否 Windows */
export const isWindows: boolean = /Windows/i.test(ua())

/** 是否 Linux（排除 Android） */
export const isLinux: boolean = /Linux/i.test(ua()) && !/Android/i.test(ua())

/** 是否移动端 */
export const isMobile: boolean = /Android|iPhone|iPad|iPod|Mobile|HarmonyOS/i.test(ua())

// ------- 设备指纹 -------

/**
 * 设备指纹
 */
export const deviceFingerprint: string = (() => {
    if (!isBrowser) return 'unknown'
    const n = navigator
    const s = screen
    return [
        isTauri ? 'tauri' : 'web', // 区分运行环境，让 Tauri 与 Web 派生不同密钥
        n.platform,
        String(n.hardwareConcurrency),
        String(n.maxTouchPoints),
        String(Math.min(s.width, s.height)),    // 归一化，旋转屏/横竖屏不改变
        String(Math.max(s.width, s.height)),
        String(s.pixelDepth || s.colorDepth),   // pixelDepth 优先，色彩管理下更稳
    ].join('|')
})()

export const deviceId: string = SHA256(deviceFingerprint).toString().slice(0, 32).toLowerCase()

// ------- 快捷键修饰键 -------

/**
 * 主修饰键名，用于快捷键 `key` 拼接
 * - macOS: 'meta'（Command 键）
 * - Windows / Linux: 'ctrl'
 */
export const modKey = (): string => (isMac ? 'meta' : 'ctrl')

/**
 * 生成跨平台快捷键字符串
 * @example modKeyCombo('k')  // macOS: 'meta+k'，其它: 'ctrl+k'
 */
export const modKeyCombo = (key: string): string => `${modKey()}+${key}`

// ------- 系统暗色偏好 -------

const DARK_QUERY = '(prefers-color-scheme: dark)'

/**
 * 读取系统是否偏好暗色
 * 非浏览器环境（SSR / Node）返回 false
 */
export const getSystemDark = (): boolean => isBrowser ? window.matchMedia(DARK_QUERY).matches : false

/**
 * 监听系统暗色偏好变化
 * @param cb 变化时回调，参数为最新的 isDark
 * @returns 取消监听的函数
 *
 * @example
 * const off = watchSystemDark(dark => { ... })
 * // 组件卸载时
 * off()
 */
export function watchSystemDark(cb: (isDark: boolean) => void): () => void {
    if (!isBrowser) return () => { }

    const mq = window.matchMedia(DARK_QUERY)

    // 先主动回调一次，保证初始状态同步
    cb(mq.matches)

    const handler = (e: MediaQueryListEvent) => cb(e.matches)
    mq.addEventListener('change', handler)

    return () => mq.removeEventListener('change', handler)
}