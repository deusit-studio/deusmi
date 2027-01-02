import { colord, extend } from 'colord'
import mixPlugin from 'colord/plugins/mix'
import type { GlobalThemeOverrides } from 'naive-ui'
import { ACCENT_PRESETS } from '@/config/color'
import type { AccentPreset } from '@/config/color'

// 注册 mix 插件（colord 默认不含 mix）
extend([mixPlugin])

export type ThemeMode = 'light' | 'dark' | 'auto'
export type AccentTheme = AccentPreset

/** 按 id 查预设色 */
export const getAccent = (id: string) => ACCENT_PRESETS.find(a => a.id === id)

/**
 * 求在给定背景色上可读的前景色：同色相、反转亮度。
 * 浅色背景(L>55) → 加深；深色背景(L≤55) → 变浅。
 */
export function readableTextColor(hex: string): string {
    const { h, s, l } = colord(hex).toHsl()
    const nextL = l > 55 ? Math.max(l - 35, 15) : Math.min(l + 40, 90)
    return colord({ h, s, l: nextL }).toHex()
}

/**
 * 生成 1–10 色阶（参考 TDesign 的命名习惯）
 * 1 最浅 → 6 原色 → 10 最深
 */
function generateColorScale(hex: string): Record<number, string> {
    const base = colord(hex)
    const mix = (ratio: number, target: 'white' | 'black') => base.mix(target === 'white' ? '#ffffff' : '#000000', ratio).toHex()

    return {
        1: mix(0.95, 'white'),
        2: mix(0.90, 'white'),
        3: mix(0.75, 'white'),
        4: mix(0.55, 'white'),
        5: mix(0.30, 'white'),
        6: base.toHex(),
        7: mix(0.10, 'black'),
        8: mix(0.25, 'black'),
        9: mix(0.45, 'black'),
        10: mix(0.65, 'black'),
    }
}

/**
 * hex + isDark → Naive UI themeOverrides
 * 暗色模式下 hover 用更亮一档，保证暗背景上的可见度
 */
export function colorToOverrides(hex: string, isDark: boolean): GlobalThemeOverrides {
    const p = generateColorScale(hex)
    const pick = (k: number) => p[k] ?? hex

    return {
        common: {
            primaryColor: pick(6),
            primaryColorHover: isDark ? pick(4) : pick(5),
            primaryColorPressed: pick(7),
            primaryColorSuppl: isDark ? pick(4) : pick(5),
        },
    }
}

/**
 * 把色阶写成 CSS 变量注入 <head>
 * 供自定义组件、ECharts、UnoCSS 等使用
 */
let styleEl: HTMLStyleElement | null = null

export function injectColorVars(hex: string, isDark: boolean) {
    const p = generateColorScale(hex)

    styleEl?.remove()
    styleEl = document.createElement('style')
    styleEl.dataset.theme = 'dynamic'
    styleEl.textContent = `:root${isDark ? '.dark' : ''} {
        --brand-1: ${p[1]};
        --brand-2: ${p[2]};
        --brand-3: ${p[3]};
        --brand-4: ${p[4]};
        --brand-5: ${p[5]};
        --brand-6: ${p[6]};
        --brand-7: ${p[7]};
        --brand-8: ${p[8]};
        --brand-9: ${p[9]};
        --brand-10: ${p[10]};
        --primary: ${p[6]};
        --primary-contrast: ${readableTextColor(p[6])};
    }`
    document.head.appendChild(styleEl)
}