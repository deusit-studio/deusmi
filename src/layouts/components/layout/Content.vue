<template>
    <NLayoutContent :native-scrollbar="false" class="view-content">
        <!-- 页面切换过渡：默认模式做淡入淡出 + 轻微上滑。
             刻意不用 mode="out-in" —— out-in 在 Tauri/WebView2 下会卡在 leave 过渡，
             导致 404/500 等错误页切回正常页时内容区空白（历史踩坑）。
             这里改为：leaving 页在离开期间 absolute 定位（脱离文档流），
             避免与 entering 页叠加造成布局跳动，同时不依赖 out-in 的排队语义。 -->
        <router-view v-slot="{ Component, route }">
            <transition name="view">
                <component :is="Component" :key="route.path" />
            </transition>
        </router-view>
    </NLayoutContent>
</template>

<style>
/* 页面切换过渡。transition 类会作用到子页面组件的根元素上（不在本组件模板作用域内），
   因此必须用非 scoped 的全局样式，否则无法命中。 */
.view-content {
    position: relative;
}

.view-enter-active,
.view-leave-active {
    transition: opacity 0.16s ease, transform 0.16s ease;
}

.view-enter-from {
    opacity: 0;
    transform: translateY(8px);
}

.view-leave-active {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    pointer-events: none;
}

.view-leave-to {
    opacity: 0;
}
</style>
