<template>
    <div class="frame-page">
        <iframe :src="frameSrc" class="frame-page__main" @load="hideLoading" />
        <NSpin v-if="loading" class="frame-page__loading" size="large" />
    </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';

const props = defineProps({
    frameSrc: {
        type: String,
        default: '',
    },
});

const loading = ref(true);

function hideLoading() {
    loading.value = false;
}

// 切换外部地址时重新进入加载态
watch(() => props.frameSrc, () => {
    loading.value = true;
});
</script>

<style scoped>
.frame-page {
    position: relative;
    width: 100%;
    height: 100%;
}

/* 加载遮罩：覆盖 iframe，待 iframe onload 后消失 */
.frame-page__loading {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
}

.frame-page__main {
    display: block;
    width: 100%;
    height: 100%;
    border: 0;
    box-sizing: border-box;
    background-color: #fff;
}

/* 暗色主题下 iframe 底色调成深色，避免加载瞬间闪白（对齐 naive-ui 暗色卡片色） */
:global(.dark) .frame-page__main {
    background-color: #18181c;
}
</style>