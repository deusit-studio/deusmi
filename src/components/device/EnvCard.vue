<template>
    <NSpace>
        <NTag v-for="stat in stats" :key="stat.key"> {{ stat.label }}{{ stat.value }}{{ stat.unit }} </NTag>
    </NSpace>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { EnvInfo, CityEnvInfo } from '@deusmi/miot';
import { useI18n } from '../../composables/useI18n';

const props = defineProps<{
    /** 环境数据（temp/pm25/hum/co2）；null 或所有字段为空时整条不显示 */
    envInfo?: EnvInfo | null;
    /** 城市天气，仅在需要显示城市信息时传入（如家庭 tab） */
    cityInfo?: CityEnvInfo | null;
}>();

const { t } = useI18n();

// 值为空字符串的指标项自动过滤，全部为空 → 组件整体不渲染
const stats = computed(() => {
    const e = props.envInfo;
    if (!e) return [];
    return [
        { key: 'temp', label: t('devices.temp'), value: e.temp ?? '', unit: '°C' },
        { key: 'temp_range', label: t('devices.tempRange'), value: `${e.temp_range?.[0] ?? ''}~${e.temp_range?.[1] ?? ''}`, unit: '°C' },
        { key: 'pm25', label: t('devices.pm25'), value: e.pm25 ?? '', unit: '' },
        { key: 'pm25_worst', label: t('devices.pm25Worst'), value: e.pm25_worst ?? '', unit: '' },
        { key: 'hum', label: t('devices.humidity'), value: e.hum ?? '', unit: '%' },
        { key: 'hum_range', label: t('devices.humRange'), value: `${e.hum_range?.[0] ?? ''}~${e.hum_range?.[1] ?? ''}`, unit: '%' },
        { key: 'co2', label: t('devices.co2'), value: e.co2 ?? '', unit: 'ppm' },
        { key: 'hcho', label: t('devices.hcho'), value: e.hcho ?? '', unit: 'mg/m³' },
    ].filter((s) => s.value !== '');
});
</script>