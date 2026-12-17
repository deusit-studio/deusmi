<template>
    <NTooltip>
        <template #trigger>
            <NButton class="px-[6px]" size="small" quaternary  @click="settingStore.toggleSidebar()">
                <span :class="settingStore.sidebarCollapsed ? 'i-line-md:menu-unfold-left' : 'i-line-md:menu-fold-left'" />
            </NButton>
        </template>
        切换边栏
    </NTooltip>
</template>

<script setup>
const settingStore = useSettingStore()
</script>