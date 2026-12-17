import { ref, onMounted, onUnmounted, type Ref } from 'vue';
import { isTauri } from '@/utils/env'
import { getCurrentWindow, type Window as TauriWindow } from '@tauri-apps/api/window';
import type { UnlistenFn } from '@tauri-apps/api/event';

export interface UseWindowControlsReturn {
    isMaximized: Ref<boolean>;
    alwaysOnTop: Ref<boolean>;
    minimize: () => Promise<void>;
    maximize: () => Promise<void>;
    restore: () => Promise<void>;
    close: () => Promise<void>;
    toggleMaxMin: () => Promise<void>;
    toggleAlwaysOnTop: () => Promise<void>;
}

export function useWindowControls(): UseWindowControlsReturn {
    const win: TauriWindow | null = isTauri ? getCurrentWindow() : null;

    const isMaximized = ref<boolean>(false);
    const alwaysOnTop = ref<boolean>(false);

    // 同步一次窗口真实状态
    async function syncState(): Promise<void> {
        if (!win) return;
        try {
            const [max, top] = await Promise.all([
                win.isMaximized(),
                win.isAlwaysOnTop(),
            ]);
            isMaximized.value = max;
            alwaysOnTop.value = top;
        } catch (e) {
            console.error('syncState failed:', e);
        }
    }

    async function minimize(): Promise<void> {
        await win?.minimize();
    }

    async function maximize(): Promise<void> {
        await win?.maximize();
    }

    async function restore(): Promise<void> {
        await win?.unmaximize();
    }

    async function close(): Promise<void> {
        await win?.close();
    }

    async function toggleMaxMin(): Promise<void> {
        if (!win) return;
        if (await win.isMaximized()) {
            await win.unmaximize();
            isMaximized.value = false;
        } else {
            await win.maximize();
            isMaximized.value = true;
        }
    }

    async function toggleAlwaysOnTop(): Promise<void> {
        if (!win) return;
        const next = !alwaysOnTop.value;
        try {
            await win.setAlwaysOnTop(next);
            alwaysOnTop.value = next;
        } catch (e) {
            // 保持原值，回滚
            alwaysOnTop.value = !next;
            console.error('setAlwaysOnTop failed:', e);
        }
    }

    let unlistenResized: UnlistenFn | null = null;

    onMounted(async () => {
        if (!win) return;
        await syncState();
        // 监听窗口尺寸变化，同步 isMaximized 状态
        unlistenResized = await win.onResized(async () => {
            try {
                isMaximized.value = await win.isMaximized();
            } catch (e) {
                console.error('onResized sync failed:', e);
            }
        });
    });

    onUnmounted(() => {
        unlistenResized?.();
    });

    return {
        isMaximized,
        alwaysOnTop,
        minimize,
        maximize,
        restore,
        close,
        toggleMaxMin,
        toggleAlwaysOnTop,
    };
}