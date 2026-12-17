<template>
    <NDropdown trigger="click" :options="menuOptions" :show-arrow="false" placement="bottom-start" @select="onSelect">
        <NButton size="small" quaternary>
            <img src="/icon.svg" class="w-4 h-4" />
            <span class="font-bold mx-1" style="color: inherit">{{ $t('common.appName') }}</span>
            <span class="i-mdi:chevron-down" />
        </NButton>
    </NDropdown>
</template>

<script setup lang="ts">
import { useI18n } from '@/composables/useI18n'
import type { DropdownOption } from 'naive-ui';
const { t } = useI18n()
const router = useRouter()
const authStore = useAuthStore()

interface MenuItem {
    key: string;
    label: string;
    children?: MenuItem[];
    type?: 'divider' | 'group';
}

const menuOptions = computed<DropdownOption[]>(() => {
    const g1: MenuItem[] = [
        { key: 'about', label: t('titlebar.about') },
        { key: 'settings', label: t('titlebar.settings') },
        { key: 'check-update', label: t('titlebar.checkUpdate') },
    ];
    const g2: MenuItem[] = [
        { key: 'devices', label: t('titlebar.deviceList') },
        { key: 'scenes', label: t('titlebar.sceneList') },
        {
            key: 'window', label: t('titlebar.window'),
            children: [
                { key: 'minimize', label: t('titlebar.minimize') },
                { key: 'maximize', label: t('titlebar.maximize') },
                { key: 'restore', label: t('titlebar.restore') },
                { key: 'always-on-top', label: t('titlebar.alwaysOnTop') },
            ],
        },
        { key: 'help', label: t('titlebar.help') },
    ];
    const g3: MenuItem[] = [
        { key: 'logout', label: t('settings.logout') },
        { key: 'quit', label: t('titlebar.quit') },
    ];
    function conv(items: MenuItem[]): DropdownOption[] {
        return items.map((it) => {
            if (it.type === 'divider') return { type: 'divider', key: it.key };
            const o: DropdownOption = { label: it.label, key: it.key };
            if (it.children) o.children = conv(it.children);
            return o;
        });
    }
    return [
        ...conv(g1),
        { type: 'divider', key: 'd1' },
        ...conv(g2),
        { type: 'divider', key: 'd2' },
        ...conv(g3),
    ];
});

function onSelect(key: string | number) {
    switch (key) {
        case 'settings':
            router.push('/settings');
            break;
        case 'devices':
            router.push('/devices');
            break;
        case 'scenes':
            router.push('/scenes');
            break;
        case 'logout':
            authStore.logout();
            router.push('/login');
            break;
        case 'quit':
            import('@tauri-apps/api/window')
                .then((m) => m.getCurrentWindow().close())
                .catch(() => window.close());
            break;
    }
}
</script>