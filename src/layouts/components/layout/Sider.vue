<template>
    <NLayoutSider bordered :width="200" :collapsed-width="64" :collapsed="settingStore.sidebarCollapsed" collapse-mode="width" :content-style="siderContentStyle">
        <!-- 菜单区：超出一屏可滚动 -->
        <NScrollbar class="sider-menu">
            <NMenu v-model:value="activeKey" :collapsed="settingStore.sidebarCollapsed" :collapsed-width="64" :collapsed-icon-size="22" :options="menuOptions" @update:value="handleSelect" />
        </NScrollbar>

        <!-- 底部固定操作：复用 NMenu 保持与主菜单样式统一 -->
        <div class="sider-bottom">
            <NMenu :value="bottomActiveKey" :collapsed="settingStore.sidebarCollapsed" :collapsed-width="64" :collapsed-icon-size="22" :options="bottomMenuOptions" @update:value="handleBottomSelect" />
        </div>
    </NLayoutSider>
</template>

<script setup lang="ts">
import type { MenuOption } from 'naive-ui'
import type { Component, CSSProperties } from 'vue'
import { computed, h } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { NIcon } from 'naive-ui'

import { sidebarMenus, bottomMenus } from '@/router/helper/menu'
import { useSettingStore } from '@/stores/modules/setting'
import { Icon } from '@/utils/iconify'
import type { MenuItem } from '@/router/helper/transform'

const settingStore = useSettingStore()
const route = useRoute()
const router = useRouter()

// 侧边栏内容：纵向 flex —— 菜单区可滚动，底部操作固定
const siderContentStyle: CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
    overflow: 'hidden',
}

// ============================================================
// 多语言：title 里的 key 是 zh-CN / en-US
// ============================================================
function pickTitle(title: unknown, fallback: string): string {
    if (!title) return fallback
    if (typeof title === 'string') return title
    if (typeof title === 'object') {
        const map = title as Record<string, string>
        return (
            map[settingStore.currentLanguage]
            ?? map['zh-CN']
            ?? Object.values(map)[0]
            ?? fallback
        )
    }
    return fallback
}

// ============================================================
// 图标渲染 —— 参考官方：renderIcon(Component) 返回 () => VNode
// ============================================================

/** 1. 把字符串转成图标组件（如 mdi:crown），运行时解析，支持后端动态下发 */
function renderStringIcon(iconName: string): Component {
    return () => h(Icon, { icon: iconName });
}

/** 2. 无 icon 时，用标题首字做占位（一个 Component） */
function createInitialIcon(text: string): Component {
    return () =>
        h('span', { class: 'menu-initial' }, text.charAt(0).toUpperCase(),) as any
}

/** 3. 官方标准写法：把任意 Component 包成 () => h(NIcon) */
function renderIcon(icon: Component) {
    return () => h(NIcon, null, { default: () => h(icon) })
}

// ============================================================
// 菜单构建
// ============================================================
function build(items: MenuItem[]): MenuOption[] {
    return items.map((item) => {
        const fullPath = (item.meta?.fullPath ?? item.path) as string
        const title = pickTitle(item.meta?.title, item.name as string)
        const iconName = item.meta?.icon as string | undefined

        // 有 icon → 图标组件；无 icon → 首字占位
        const innerIcon = iconName ? renderStringIcon(iconName) : createInitialIcon(title)

        const children = item.children?.length ? build(item.children) : undefined
        return {
            label: title,
            key: fullPath,
            icon: renderIcon(innerIcon),
            children,
        } as MenuOption
    })
}

const menuOptions = computed<MenuOption[]>(() => build(sidebarMenus.value))

// ============================================================
// 选中 & 跳转
// ============================================================
const activeKey = computed({
    get: () => {
        const meta = route.meta as { fullPath?: string }
        return meta.fullPath ?? route.path
    },
    set: (key: string) => {
        if (key && key !== route.path) router.push(key)
    },
})

function handleSelect(key: string) {
    if (key !== route.path) router.push(key)
}

// ============================================================
// 底部固定菜单：通知 / 设置（直接复用 layout.ts 中 hidden 路由，与主菜单同一数据源）
// ============================================================
const bottomMenuOptions = computed<MenuOption[]>(() => {
    const items = build(bottomMenus);
    // 分隔线插在最后一项（设置）之前
    if (items.length > 1) {
        items.splice(items.length - 1, 0, { type: 'divider', key: 'bottom-divider' });
    }
    return items;
});

const bottomActiveKey = computed(() => route.path)

function handleBottomSelect(key: string) {
    if (key !== route.path) router.push(key)
}
</script>

<style scoped>
/* 菜单区：占满剩余高度，超出一屏滚动（用 NScrollbar 统一滚动条样式） */
.sider-menu {
    flex: 1;
    min-height: 0;
}
/* 无 icon 时的首字占位符 */
.menu-initial {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 18px;
    height: 18px;
    border-radius: 4px;
    background: color-mix(in srgb, var(--primary, #2080f0) 15%, transparent);
    color: var(--primary, #2080f0);
    font-size: 11px;
    font-weight: 600;
    line-height: 1;
    user-select: none;
}

:global(.dark) .menu-initial {
    background: color-mix(in srgb, var(--primary, #2080f0) 25%, transparent);
    color: var(--primary, #2080f0);
}
</style>
