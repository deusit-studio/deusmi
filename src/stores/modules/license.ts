import { defineStore } from 'pinia';
import { activateLicense, validateLicense } from '@/api/license';
import { resetRoutes } from '@/router/helper/menu';

export interface LicenseInfo {
    /** 授权等级：free / basic / pro / enterprise */
    level: string;
    /** 授权到期时间，null = 永久 */
    expiresAt: string | null;
    /** 授权拥有者 */
    owner?: string;
    /** 已解锁的功能标识（可选，用于按钮级权限） */
    features?: string[];
}

interface State {
    /** 激活码；null = 未激活 */
    code: string | null;
    /** 授权信息；null = 尚未校验过 */
    info: LicenseInfo | null;
}

export const useLicenseStore = defineStore('license', {
    state: (): State => ({
        code: null,
        info: null,
    }),

    getters: {
        isActivated(state): boolean {
            return !!state.code && !!state.info;
        },
        /** 是否 VIP（等级不是 free） */
        isVip(state): boolean {
            return !!state.info && state.info.level !== 'free';
        },
        level(state): string {
            return state.info?.level ?? 'free';
        },
    },

    actions: {
        /** 用户输入激活码：校验 + 存储 */
        async activate(code: string) {
            const info = await activateLicense(code);
            this.code = code;
            this.info = info;
        },

        /**
         * 应用启动 / 刷新后恢复：
         * 本地已有 code，但要重新校验一次（可能过期 / 被吊销）
         */
        async restore(): Promise<boolean> {
            if (!this.code) return false;
            try {
                this.info = await validateLicense(this.code);
                return true;
            } catch {
                this.reset();
                return false;
            }
        },

        /** 取消激活 */
        reset() {
            this.code = null;
            this.info = null;
            resetRoutes();
        },
    },

    persist: {
        key: 'deusmi:license',
        pick: ['code'],
    },
});