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
        isDark(state): boolean {
            return state.mode === 'auto' ? state.systemDark : state.mode === 'dark';
        },

        currentColor(state): string {
            if (state.accent.type === 'custom') return state.accent.color;
            return getAccent(state.accent.id)?.color ?? DEFAULT_ACCENT.color;
        },

        accentTheme(state): AccentTheme | null {
            if (state.accent.type === 'custom') return null;
            return getAccent(state.accent.id) ?? null;
        },

        activeId(state): string {
            return state.accent.type === 'custom' ? 'custom' : state.accent.id;
        },

        isCustom(state): boolean {
            return state.accent.type === 'custom';
        },

        naiveTheme(): typeof darkTheme | undefined {
            return this.isDark ? darkTheme : undefined;
        },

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