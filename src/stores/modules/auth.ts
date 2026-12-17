import { defineStore } from 'pinia';
import { useSettingStore } from './setting';
import { useDeviceStore } from './device';
import { useScenesStore } from './scenes';
import { getMiotClient, type AuthSession, type UserProfile, type MiCredential, type ServerCountry  } from '@deusmi/miot';

/**
 * 认证 store —— 当前登录的小米账号信息
 */

/** 认证模块的 State 类型 */
export interface AuthState {
    /** 登录会话 */
    session: AuthSession | null;
    /** 用户资料（昵称/头像等，登录或恢复会话后拉取） */
    profile: UserProfile | null;
    /** 是否正在登录 */
    loggingIn: boolean;
    /** 最近一次登录错误信息 */
    error: string;
}

export const useAuthStore = defineStore('auth', {
    state: (): AuthState => ({
        session: null,
        profile: null,
        loggingIn: false,
        error: '',
    }),

    getters: {
        /** 是否已登录（有会话即视为已登录） */
        isLoggedIn(state): boolean {
            return !!state.session;
        },

        /** 当前登录账号的凭证 */
        credential(state): MiCredential | {} {
            return state.session?.credential ?? {};
        },
    },

    actions: {
        async login(mode: 'qr' | 'password', payload: Record<string, string|number>, signal?: AbortSignal): Promise<void> {
            this.loggingIn = mode === 'password';
            this.error = '';
            try {
                const credential = await getMiotClient().user.login(mode, payload, signal);
                this.session = {
                    sid: getMiotClient().sid,
                    newDomain: getMiotClient().newDomain,
                    mode,
                    credential,
                    loginTime: new Date().toISOString(),
                };
            } catch (e) {
                if (signal?.aborted) throw e; // 主动取消不算错误，不覆盖 error
                if (mode === 'password') {
                    this.error = e instanceof Error ? e.message : 'login failed';
                }
                throw e;
            } finally {
                this.loggingIn = false;
            }
        },

        /**
         * 刷新后从已有 session 恢复 profile（不重新登录）。
         * 无 session 时直接跳过；凭据失效时抛错，由守卫决定是否跳登录。
         */
        async restoreProfile(): Promise<void> {
            if (!this.session) return;
            getMiotClient().setCredential(this.session.credential);
            this.profile = await getMiotClient().user.getProfile();
            // 刷新后设置区域
            if(this.profile.region) {
                useSettingStore().setRegion(this.profile.region)
            }
        },

        /**
         * 重读持久化的 deusmi:auth 会话并恢复 profile。
         * 供 Tauri 多窗口场景使用：登录窗口写入会话后，主窗口据此同步登录态。
         * 幂等 —— 无会话时直接跳过。
         */
        async refreshSession(): Promise<void> {
            this.$hydrate();
            if (!this.session) return;
            getMiotClient().setCredential(this.session.credential);
            try {
                this.profile = await getMiotClient().user.getProfile();
            } catch {
                /* 凭据可能已失效，交由后续请求处理 */
            }
        },

        async logout() {
            try {
                await getMiotClient().user.logout();
            } finally {
                this.session = null;
                this.profile = null;
            }
        },

        /** 令牌过期时调用 —— 清空会话，强制重新登录。 */
        reauth() {
            getMiotClient().setCredential({});
            this.session = null;
        },

        /** 切换 CN 新旧域名 */
        async setNewDomain(value: boolean) {
            const client = getMiotClient();
            await client.setNewDomain(value);
            // 镜像回 store（供持久化 / UI）
            if (this.session) {
                this.session = { ...this.session, sid:client.sid, newDomain: client.newDomain };
            }
        },

        /**
         * 切换服务器区域：解析 sid，若 sid 变化则用 passToken 静默换 serviceToken，再更新区域与凭证。
         * @param region 目标区域（ServerCountry）
         */
        async switchRegion(region: ServerCountry) {
            const client = getMiotClient();
            await client.switchRegion(region.machineCode);
            // 镜像回 store（供持久化 / UI）
            if (this.session) {
                this.session = { ...this.session, sid:client.sid, credential: client.credential };
            }
            await useSettingStore().setRegion(region);
            // 换区后房屋/设备/场景数据来自新服务器，重新拉取（失败不阻塞切换，各视图进入时还会再 sync）
            useDeviceStore().getDevice().catch(() => {});
            useScenesStore().sync().catch(() => {});
        },

        /** 操作需要登录时调用 —— TODO：后续接入「使用中过期/未登录时弹出登录框」。 */
        requestLogin() {
            // 占位空实现：调用方在 !isLoggedIn 时静默跳过操作
        },

        /** 判断会话是否已过期（小米令牌约 30 天有效；缺凭证视为过期） */
        isSessionExpired(s: AuthSession | null): boolean {
            if (!s?.credential?.ssecurity || !s.credential.serviceToken) return true;
            const t = Date.parse(s.loginTime);
            if (Number.isNaN(t)) return true;
            return Date.now() - t > 30 * 24 * 60 * 60 * 1000;
        },

        /** 直接采纳已有会话（切换账号时免登录） */
        adoptSession(session: AuthSession) {
            getMiotClient().setCredential(session.credential);
            this.session = session;
            this.profile = null;
            getMiotClient().user.getProfile().then((p) => {
                this.profile = p;
            }).catch(() => {
                /* profile 获取失败不阻塞切换 */
            });
        },
    },

    persist: {
        key: 'deusmi:auth',
        pick: ['session', 'profile'],
    },
});
