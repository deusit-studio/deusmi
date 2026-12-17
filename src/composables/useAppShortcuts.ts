import { isTauri, isDev } from '@/utils/env'
import { useShortcuts } from 'vue-shortcut-manager'
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow'

export function reload(): void {
    location.reload()
}

/**
 * 打开 DevTools
 * @param force 为 true 时跳过 dev 模式检查，强制尝试打开
 */
export function openDevTools(force = false): void {
    if (!isTauri) return
    if (!force && !isDev) return
    try {
        const w = getCurrentWebviewWindow() as unknown as {
            openDevTools?: () => void
        }
        w.openDevTools?.()
    } catch (e) {
        console.error('[devtools] open failed:', e)
    }
}

// ------- 快捷键注册 -------
export function useAppShortcuts() {
    useShortcuts([
        { key: 'F5', handler: () => reload(), description: '刷新页面' },
        // 快捷键默认走非强制模式（dev 下才生效）
        { key: 'F12', handler: () => openDevTools(), description: '打开 DevTools' },
        // 强制打开：Ctrl+Shift+F12
        {
            key: 'ctrl+shift+F12',
            handler: () => openDevTools(true),
            description: '强制打开 DevTools',
        },
    ])
}