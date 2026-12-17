<template>
    <NLayout class="app-root" :content-style="rootContentStyle">
        <LayoutHeader />

        <NLayout has-sider class="app-body">
            <LayoutSider />
            <LayoutContent />
        </NLayout>

        <LayoutFooter />
    </NLayout>
</template>

<script setup lang="ts">
import type { CSSProperties } from 'vue';
import LayoutHeader from './components/layout/Header.vue';
import LayoutSider from './components/layout/Sider.vue';
import LayoutContent from './components/layout/Content.vue';
import LayoutFooter from './components/layout/Footer.vue';

const rootContentStyle: CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
};
</script>

<style>
.app-root {
    height: 100vh;
    width: 100vw;
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
}
.app-body {
    flex: 1;
    overflow: hidden;
}
</style>
