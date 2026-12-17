<template>
    <NModal :show="show" preset="card" :title="t('settings.regionModalTitle')" style="width: 480px" @update:show="(value: boolean) => emit('update:show', value)" @after-enter="scrollToSelected">
        <div class="space-y-3">
            <NInput v-model:value="keyword" :placeholder="t('settings.regionPlaceholder')" clearable />
            <NSpin :show="loading" size="large" :description="t('common.loading')" class="border border-gray-200 dark:border-white/10 rounded">
                <NScrollbar ref="scrollbarRef" trigger="none" style="height: 320px">
                    <NButton v-for="country in filtered" :key="country.countryCode" :type="country.countryCode === setting.region.countryCode ? 'primary' : 'default'" :secondary="country.countryCode === setting.region.countryCode" :quaternary="country.countryCode !== setting.region.countryCode" @click="select(country)" :data-selected="country.countryCode === setting.region.countryCode" block>
                        <div class="flex justify-between w-100">
                            <span>{{ country.name }}</span>
                            <span class="text-xs text-gray-400">{{ country.countryCode.toUpperCase() }}</span>
                        </div>
                    </NButton>
                </NScrollbar>
            </NSpin>
        </div>
    </NModal>
</template>

<script setup lang="ts">
import { computed, ref, watch, nextTick } from 'vue';
import type { ScrollbarInst } from 'naive-ui';
import { useI18n } from '../../composables/useI18n';
import { useSettingStore } from '../../stores/modules/setting';
import { getServers, type ServerCountry } from '@deusmi/miot';

const props = defineProps<{ show: boolean }>();
const emit = defineEmits<{
    (event: 'update:show', value: boolean): void;
    (event: 'select', country: ServerCountry): void;
}>();

const { t } = useI18n();
const setting = useSettingStore();
const keyword = ref('');
const loading = ref(false);
const countries = ref<ServerCountry[]>([]);
const loadedLocale = ref('');
const scrollbarRef = ref<ScrollbarInst | null>(null);

type InnerScrollbarInst = {
    containerRef?: HTMLElement;
    scrollTo?: (options: { el?: HTMLElement; top?: number; behavior?: ScrollBehavior }) => void;
};

function scrollToSelected() {
    const inner = (scrollbarRef.value as unknown as { scrollbarInstRef?: InnerScrollbarInst } | null)?.scrollbarInstRef;
    const container = inner?.containerRef;
    const selectedElement = container?.querySelector<HTMLElement>('[data-selected="true"]');
    if (!inner || !selectedElement) return;
    inner.scrollTo?.({ el: selectedElement, behavior: 'smooth' });
}

const filtered = computed<Array<ServerCountry>>(() => {
    const query = keyword.value.trim().toLowerCase();
    const matched = query ? countries.value.filter( country =>
            country.name.toLowerCase().includes(query) || country.countryCode.toLowerCase().includes(query)
        ) : countries.value;
    return matched.map((country) => ({ ...country }));
});

watch(
    () => props.show,
    async (visible) => {
        if (!visible) return;
        keyword.value = '';
        const locale = setting.currentLanguage;
        const needLoad = !(countries.value.length && loadedLocale.value === locale);
        if (needLoad) {
            loading.value = true;
            try {
                countries.value = getServers(locale);
                loadedLocale.value = locale;
            } catch (error) {
                window.$message.error(error instanceof Error ? error.message : String(error));
            } finally {
                loading.value = false;
            }
        }
        await nextTick();
        scrollToSelected();
    },
    { immediate: true },
);

function select(country: ServerCountry) {
    emit('select', country);
    emit('update:show', false);
}
</script>