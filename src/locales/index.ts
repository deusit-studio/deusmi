import type { DropdownOption, NDateLocale, NLocale } from 'naive-ui'
import { dateEnUS, dateZhCN, enUS, zhCN } from 'naive-ui'
import type { I18nOptions } from 'vue-i18n'
import { createI18n } from 'vue-i18n'

interface LangModule {
    default: Record<string, any> & { lang?: string }
}

const langModules = import.meta.glob<LangModule>('./lang/*.json', { eager: true })

const pathToLocale = (path: string): string | undefined =>
    path.match(/\.\/lang\/([^.]+)\.json$/)?.[1]?.replace(/_/g, '-')

const PRIORITY_LOCALES = ['zh-CN', 'en-US']

interface LangEntry {
    code: string
    label: string
    messages: Record<string, any>
}

const entries: LangEntry[] = []
Object.entries(langModules).forEach(([path, module]) => {
    const code = pathToLocale(path)
    if (!code) return
    const messages = module.default ?? {}
    entries.push({
        code,
        label: typeof messages.lang === 'string' ? messages.lang : code,
        messages: { ...messages },
    })
})

entries.sort((a, b) => {
    const ia = PRIORITY_LOCALES.indexOf(a.code)
    const ib = PRIORITY_LOCALES.indexOf(b.code)
    if (ia !== -1 && ib !== -1) return ia - ib
    if (ia !== -1) return -1
    if (ib !== -1) return 1
    return a.code.localeCompare(b.code)
})

export const supportedLocales: string[] = entries.map(e => e.code)
export type SupportedLocale = string

/** 下拉选项（普通数组，不是 computed） */
export const languageiLst: DropdownOption[] = entries.map(e => ({
    label: e.label,
    key: e.code,
}))

/** 兼容旧变量名 */
export const langCode = supportedLocales

const messages: I18nOptions['messages'] = {}
entries.forEach(e => { messages[e.code] = e.messages })

const DEFAULT_LOCALE = PRIORITY_LOCALES[0] ?? supportedLocales[0] ?? 'zh-CN'

// ------- Naive UI locale 注册表 -------
const naiveLocaleRegistry: Record<string, { locale: NLocale; dateLocale: NDateLocale }> = {
    'zh-CN': { locale: zhCN, dateLocale: dateZhCN },
    'en-US': { locale: enUS, dateLocale: dateEnUS },
}

const fallbackNaiveLocale =
    naiveLocaleRegistry[DEFAULT_LOCALE]
    ?? naiveLocaleRegistry['zh-CN']
    ?? Object.values(naiveLocaleRegistry)[0]

export const getNaiveLocale = (locale: string): NLocale => {
    if (import.meta.env.DEV && !naiveLocaleRegistry[locale]) {
        console.warn(`[i18n] Naive UI 未配置 locale: ${locale}，已 fallback`)
    }
    return (naiveLocaleRegistry[locale] ?? fallbackNaiveLocale).locale
}

export const getNaiveDateLocale = (locale: string): NDateLocale => {
    return (naiveLocaleRegistry[locale] ?? fallbackNaiveLocale).dateLocale
}

// ------- 语言标准化 -------
const prefixMap = new Map<string, string[]>()
for (const code of supportedLocales) {
    const prefix = code.split('-')[0].toLowerCase()
    const list = prefixMap.get(prefix) ?? []
    list.push(code)
    prefixMap.set(prefix, list)
}

export const normalizeLocale = (locale?: string | null): SupportedLocale | undefined => {
    if (!locale) return undefined
    const lower = locale.toLowerCase().replace(/_/g, '-')
    const parts = lower.split('-')
    const prefix = parts[0]

    const exact = supportedLocales.find(c => c.toLowerCase() === lower)
    if (exact) return exact

    const candidates = prefixMap.get(prefix)
    if (!candidates?.length) return undefined

    const regionMatch = candidates.find(c => {
        const region = c.split('-')[1]
        return region && parts.includes(region.toLowerCase())
    })
    if (regionMatch) return regionMatch

    return candidates[0]
}

export const getBrowserLocale = (): SupportedLocale => {
    if (typeof navigator === 'undefined') return DEFAULT_LOCALE
    const browserLocales = navigator.languages?.length
        ? navigator.languages
        : [navigator.language]
    for (const item of browserLocales) {
        const matched = normalizeLocale(item)
        if (matched) return matched
    }
    return DEFAULT_LOCALE
}

export const i18n = createI18n({
    legacy: false,
    locale: DEFAULT_LOCALE,
    fallbackLocale: DEFAULT_LOCALE,
    messages,
    globalInjection: true,
})

export async function initLanguage() {
    const { default: useSettingStore } = await import('@/stores/modules/setting')
    const settingStore = useSettingStore()

    if (!settingStore.language) {
        await settingStore.setLanguage(getBrowserLocale())
    } else {
        i18n.global.locale.value = settingStore.language
        document.documentElement.lang = settingStore.language
    }
}

export default i18n