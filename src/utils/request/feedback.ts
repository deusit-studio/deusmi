import { createDiscreteApi } from 'naive-ui';
import { computed } from 'vue';
import { getActivePinia } from 'pinia';

import { getNaiveDateLocale, getNaiveLocale } from '@/locales';
import { useSettingStore } from '@/stores/modules/setting';
import { useThemeStore } from '@/stores/modules/theme';

type RequestFeedbackApi = ReturnType<typeof createDiscreteApi<'message' | 'dialog'>>;

let api: RequestFeedbackApi | null = null;

const getApi = (): RequestFeedbackApi => {
    if (api) return api;

    // 首次使用才初始化：此刻 pinia 已就绪，能拿到主题与语言
    const pinia = getActivePinia();
    const themeStore = pinia ? useThemeStore(pinia) : null;
    const settingStore = pinia ? useSettingStore(pinia) : null;

    api = createDiscreteApi(['message', 'dialog'], {
        configProviderProps: computed(() => ({
            theme: themeStore?.naiveTheme ?? null,
            themeOverrides: themeStore?.themeOverrides,
            locale: settingStore ? getNaiveLocale(settingStore.currentLanguage) : undefined,
            dateLocale: settingStore ? getNaiveDateLocale(settingStore.currentLanguage) : undefined,
        })),
    });

    return api;
};

/** 请求层统一提示（非组件上下文，走 naive-ui 离散 API，随主题/语言联动） */
export const message = {
    error: (content: string) => getApi().message.error(content),
    warning: (content: string) => getApi().message.warning(content),
    success: (content: string) => getApi().message.success(content),
};

export const dialog = {
    error: (options: { title?: string; content: string }) => getApi().dialog.error(options),
};
