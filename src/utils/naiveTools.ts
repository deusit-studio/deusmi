/**********************************
 * Naive UI 离散 API 统一封装（TypeScript）
 *   - 主题：由 useThemeStore 驱动
 *   - 语言：由 @/locales 提供（与 vue-i18n 同源）
 *   - 文案：参数 > i18n 语言文件 > Naive UI 框架 locale 三层回退
 **********************************/

import type {
    ConfigProviderProps,
    DialogApi,
    DialogOptions,
    DialogReactive,
    LoadingBarApi,
    MessageApi,
    MessageOptions,
    MessageReactive,
    ModalApi,
    NotificationApi,
} from 'naive-ui'
import { createDiscreteApi, darkTheme } from 'naive-ui'
import { useThemeStore } from '@/stores/modules/theme'
import { useSettingStore } from '@/stores/modules/setting'
import { getNaiveLocale, getNaiveDateLocale, i18n } from '@/locales'
import { isNil } from 'lodash-es'

// ====================================================================
// 类型定义
// ====================================================================

type MessageType = 'loading' | 'success' | 'error' | 'info' | 'warning'

/** Message 额外选项：允许 key 用于同 key 更新 */
interface MessageExtraOptions extends MessageOptions {
    key?: string | number
    duration?: number
}

/** Dialog confirm 参数：type 去掉 'default'（DialogApi 里没有 default 方法） */
interface DialogConfirmOption extends Omit<DialogOptions, 'type'> {
    type?: 'warning' | 'error' | 'success' | 'info'
    confirm?: (e: MouseEvent) => void | Promise<void>
    cancel?: (e: MouseEvent) => void | Promise<void>
}

/** 通用文案集合 */
interface ButtonTexts {
    confirm: string
    cancel: string
    ok: string
    close: string
}

/** 增强后的 Message 实例 */
export interface EnhancedMessageApi {
    loading: (content: string | string[], option?: MessageExtraOptions) => void
    success: (content: string | string[], option?: MessageExtraOptions) => void
    error: (content: string | string[], option?: MessageExtraOptions) => void
    info: (content: string | string[], option?: MessageExtraOptions) => void
    warning: (content: string | string[], option?: MessageExtraOptions) => void
    destroy: (key: string | number, duration?: number) => void
    removeMessage: (key: string | number, duration?: number) => void
}

/**
 * 增强后的 Dialog
 * - success 保持原生签名（避免与 DialogApi 冲突）
 * - 新增 confirm / danger
 */
export interface EnhancedDialogApi extends DialogApi {
    confirm: (option?: DialogConfirmOption) => DialogReactive
    danger: (option?: DialogConfirmOption) => DialogReactive
}

/** setupNaiveDiscreteApi 的返回值 */
export interface NaiveDiscreteApi {
    message: EnhancedMessageApi
    dialog: EnhancedDialogApi
    notification: NotificationApi
    loadingBar: LoadingBarApi
    modal: ModalApi
    configProviderProps: ComputedRef<ConfigProviderProps>
}

// ====================================================================
// 通用文案解析：参数 > i18n > Naive UI locale
// ====================================================================

function resolveText(
    i18nKey: string,
    frameworkFallback: () => string | undefined,
): string {
    if (i18nKey && i18n.global.te(i18nKey)) {
        return String(i18n.global.t(i18nKey))
    }
    return frameworkFallback() ?? ''
}

/**
 * 响应式按钮文案源
 * 依赖 settingStore.currentLanguage + i18n.global.locale
 */
function useButtonTexts(): ComputedRef<ButtonTexts> {
    const settingStore = useSettingStore()

    return computed<ButtonTexts>(() => {
        const lang = settingStore.currentLanguage
        const locale = getNaiveLocale(lang)

        return {
            confirm: resolveText(
                'common.confirm',
                () => locale?.Popconfirm?.positiveText,
            ),
            cancel: resolveText(
                'common.cancel',
                () => locale?.Popconfirm?.negativeText,
            ),
            ok: resolveText(
                'common.ok',
                () => locale?.global?.confirm,
            ),
            // NLocale.global 里没有 close，只走 i18n 或硬编码
            close: i18n.global.te('common.close')
                ? String(i18n.global.t('common.close'))
                : 'Close',
        }
    })
}

// ====================================================================
// 1. Message —— 支持同 key 更新、数组批量、统一销毁
// ====================================================================
export function setupMessage(NMessage: MessageApi): EnhancedMessageApi {
    class Message implements EnhancedMessageApi {
        private static instance: Message | null = null
        private messages: Record<string | number, MessageReactive> = {}
        private removeTimers: Record<string | number, ReturnType<typeof setTimeout>> = {}

        constructor() {
            if (Message.instance) {
                return Message.instance
            }
            Message.instance = this
        }

        removeMessage(key: string | number, duration = 5000): void {
            if (this.removeTimers[key]) {
                clearTimeout(this.removeTimers[key])
            }
            this.removeTimers[key] = setTimeout(() => {
                this.messages[key]?.destroy()
            }, duration)
        }

        destroy(key: string | number, duration = 200): void {
            setTimeout(() => {
                this.messages[key]?.destroy()
            }, duration)
        }

        private showMessage(
            type: MessageType,
            content: string | string[],
            option: MessageExtraOptions = {},
        ): void {
            const invoke = NMessage[type] as (
                c: string,
                o?: MessageOptions,
            ) => MessageReactive

            // 数组内容逐条展示
            if (Array.isArray(content)) {
                content.forEach(msg => invoke(msg, option))
                return
            }

            // 无 key：直接调用
            if (option.key === undefined || option.key === null) {
                invoke(content, option)
                return
            }

            // 有 key：就地更新或创建
            const current = this.messages[option.key]
            if (current) {
                current.type = type
                current.content = content
            }
            else {
                this.messages[option.key] = invoke(content, {
                    ...option,
                    duration: 0,
                    onAfterLeave: () => {
                        delete this.messages[option.key as string | number]
                    },
                })
            }
            this.removeMessage(option.key, option.duration ?? 5000)
        }

        loading(content: string | string[], option?: MessageExtraOptions): void {
            this.showMessage('loading', content, option)
        }

        success(content: string | string[], option?: MessageExtraOptions): void {
            this.showMessage('success', content, option)
        }

        error(content: string | string[], option?: MessageExtraOptions): void {
            this.showMessage('error', content, option)
        }

        info(content: string | string[], option?: MessageExtraOptions): void {
            this.showMessage('info', content, option)
        }

        warning(content: string | string[], option?: MessageExtraOptions): void {
            this.showMessage('warning', content, option)
        }
    }

    return new Message()
}

// ====================================================================
// 2. Dialog —— confirm / danger / success（三层文案回退）
// ====================================================================
export function setupDialog(NDialog: DialogApi): EnhancedDialogApi {
    const texts = useButtonTexts()

    const enhanced = NDialog as EnhancedDialogApi

    // —— 新增 confirm ——
    enhanced.confirm = function (
        option: DialogConfirmOption = {},
    ): DialogReactive {
        const showIcon = !isNil(option.title)
        const type = option.type ?? 'warning'
        const invoke = NDialog[type] as (o?: DialogOptions) => DialogReactive

        return invoke({
            showIcon,
            positiveText: option.positiveText ?? texts.value.confirm,
            negativeText: option.negativeText ?? texts.value.cancel,
            onPositiveClick: option.confirm,
            onNegativeClick: option.cancel,
            onMaskClick: option.cancel,
            ...option,
        })
    }

    // —— 新增 danger ——
    enhanced.danger = function (
        option: DialogConfirmOption = {},
    ): DialogReactive {
        return enhanced.confirm({
            type: 'error',
            ...option,
        })
    }

    // —— 覆盖 success（保持原生签名） ——
    const originalSuccess = NDialog.success.bind(NDialog)
    enhanced.success = function (option: DialogOptions): DialogReactive {
        return originalSuccess({
            showIcon: true,
            positiveText: option.positiveText ?? texts.value.ok,
            ...option,
        })
    }

    return enhanced
}

// ====================================================================
// 3. LoadingBar —— 保持结构，便于日后扩展
// ====================================================================
export function setupLoadingBar(loadingBar: LoadingBarApi): LoadingBarApi {
    return loadingBar
}

// ====================================================================
// 4. 全局配置：主题 + 语言（响应式）
// ====================================================================
function useConfigProviderProps(): ComputedRef<ConfigProviderProps> {
    const themeStore = useThemeStore()
    const settingStore = useSettingStore()

    return computed<ConfigProviderProps>(() => {
        const lang = settingStore.currentLanguage
        return {
            theme: themeStore.isDark ? darkTheme : undefined,
            themeOverrides: themeStore.themeOverrides,
            locale: getNaiveLocale(lang),
            dateLocale: getNaiveDateLocale(lang),
        }
    })
}

// ====================================================================
// 5. 创建离散 API 并挂载到 window
// ====================================================================
export function setupNaiveDiscreteApi(): NaiveDiscreteApi {
    const configProviderProps = useConfigProviderProps()

    const {
        message,
        dialog,
        notification,
        loadingBar,
        modal,
    } = createDiscreteApi(
        ['message', 'dialog', 'notification', 'loadingBar', 'modal'],
        {
            configProviderProps,
            modalProviderProps: {
                to: 'body',
            },
        },
    )

    const enhancedMessage = setupMessage(message)
    const enhancedDialog = setupDialog(dialog)
    const enhancedLoadingBar = setupLoadingBar(loadingBar)

    // 挂载到 window（类型见下方的 .d.ts）
    window.$message = enhancedMessage
    window.$dialog = enhancedDialog
    window.$notification = notification
    window.$loadingBar = enhancedLoadingBar
    window.$modal = modal

    return {
        message: enhancedMessage,
        dialog: enhancedDialog,
        notification,
        loadingBar: enhancedLoadingBar,
        modal,
        configProviderProps,
    }
}

// ====================================================================
// 附：供组件内复用的文案 hook
// ====================================================================
export function useNaiveButtonTexts(): ComputedRef<ButtonTexts> {
    return useButtonTexts()
}

// ====================================================================
// 扩展 Window：让 window.$message / $dialog 等具备类型
// ====================================================================
declare global {
    interface Window {
        $message: EnhancedMessageApi
        $dialog: EnhancedDialogApi
        $notification: NotificationApi
        $loadingBar: LoadingBarApi
        $modal: ModalApi
    }
}