import { defineStore } from 'pinia';
import { darkTheme } from 'naive-ui';
import { ACCENT_PRESETS } from '@/config/color';
import { getSystemDark } from '@/utils/env';
import { getAccent, colorToOverrides, injectColorVars } from '@/utils/color';
import type { ThemeMode, AccentTheme } from '@/utils/color';

const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const DEFAULT_ACCENT = ACCENT_PRESETS[0];

export type AccentSelection =
    | { type: 'preset'; id: string }
    | { type: 'custom'; color: string };

export interface ThemeState {
    mode: ThemeMode;
    accent: AccentSelection;
    /** 系统是否偏好暗色（运行时读取，不持久化） */
    systemDark: boolean;
}

export const useThemeStore = defineStore('theme', {
    state: (): ThemeState => ({
        mode: 'auto',
        accent: { type: 'preset', id: DEFAULT_ACCENT.id },
        systemDark: getSystemDark(),
    }),

    getters: {
        /** 是否暗色：auto 模式跟随系统（systemDark），手动模式取 mode */
        isDark(state): boolean {
            return state.mode === 'auto' ? state.systemDark : state.mode === 'dark';
        },

        /** 当前强调色 hex：custom 直接取自定义色，preset 取预设（id 无效回退默认色） */
        currentColor(state): string {
            if (state.accent.type === 'custom') return state.accent.color;
            return getAccent(state.accent.id)?.color ?? DEFAULT_ACCENT.color;
        },

        /** 预设主题的完整 AccentTheme（供 colorToOverrides 用）；custom 时无预设主题 → null */
        accentTheme(state): AccentTheme | null {
            if (state.accent.type === 'custom') return null;
            return getAccent(state.accent.id) ?? null;
        },

        /** 强调色选择器的激活项 id（custom 选色时显示「自定义」） */
        activeId(state): string {
            return state.accent.type === 'custom' ? 'custom' : state.accent.id;
        },

        /** 是否正在使用自定义强调色（custom 分支） */
        isCustom(state): boolean {
            return state.accent.type === 'custom';
        },

        /** naive-ui 主题：暗色 → darkTheme，亮色 → undefined（走 naive 默认） */
        naiveTheme(): typeof darkTheme | undefined {
            return this.isDark ? darkTheme : undefined;
        },

        /** naive-ui 主题覆盖：由当前强调色 + 明暗派生（primaryColor/primaryColorHover/primaryColorPressed/primaryColorSuppl） */
        themeOverrides(): ReturnType<typeof colorToOverrides> {
            return colorToOverrides(this.currentColor, this.isDark);
        },
    },

    actions: {
        setMode(m: ThemeMode) {
            this.mode = m;
        },

        useAccent(id: string) {
            if (!getAccent(id)) return;
            this.accent = { type: 'preset', id };
        },

        useCustomColor(hex: string) {
            if (!HEX_RE.test(hex)) return;
            this.accent = { type: 'custom', color: hex };
        },

        /** 更新系统暗色状态（由外部监听回调触发） */
        setSystemDark(value: boolean) {
            this.systemDark = value;
        },

        syncDom() {
            document.documentElement.classList.toggle('dark', this.isDark);
            injectColorVars(this.currentColor, this.isDark);
        },
    },

    persist: {
        key: 'deusmi:theme',
        pick: ['mode', 'accent'],
    },
});

export default useThemeStore;