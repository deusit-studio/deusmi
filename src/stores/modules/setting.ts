import { defineStore } from 'pinia';
import { deviceId } from '@/utils/env';
import { useAuthStore } from './auth';
import type { SupportedLocale } from '@/locales';
import { getMiotClient, resolveServerCountry, type AuthSession, type ServerCountry } from '@deusmi/miot';

/** 单个账号信息 */
export interface AccountInfo {
    /** 账号（唯一） */
    username: string;
    /** 密码（仅在勾选「记住密码」时保存） */
    password: string;
    /** 备注（可选，方便用户区分） */
    remark?: string;
    /** 是否为当前登录的账号 */
    active: boolean;
    /** 小米登录凭证（登录成功后写入，用于一键切换免登录） */
    session?: AuthSession;
}

/** go2rtc 桥接配置（摄像头实时画面） */
export interface Go2RtcConfig {
    /** go2rtc HTTP API 地址（默认本机 1984） */
    base: string;
}

/** 设置模块的 State 类型 */
export interface SettingState {
    /** 设备 ID */
    deviceId: string;
    /** 语言；null 表示从未设置过 */
    language: SupportedLocale | null;
    /** 服务器区域信息 */
    region: ServerCountry;
    /** 快捷开关音效（开关设备时播放提示音） */
    switchSound: boolean;
    /** 登录过的账号列表（账号密码），其中 active 为 true 的是当前登录账号 */
    accounts: AccountInfo[];
    /** 是否开机自启动 */
    autoStart: boolean;
    /** 侧边栏是否展开 */
    sidebarOpened: boolean;
    /** go2rtc 桥接（摄像头实时画面）配置 */
    go2rtc: Go2RtcConfig;
}

export const useSettingStore = defineStore('setting', {
    state: (): SettingState => ({
        deviceId: '',
        language: null,
        region: { machineCode: 'cn', countryCode: 'CN', name: '中国大陆' },
        switchSound: true,
        accounts: [],
        autoStart: false,
        sidebarOpened: true,
        go2rtc: { base: 'http://localhost:1984' },
    }),

    getters: {
        /** 给 UI 用的语言，永不为空（用于绑定 select 等） */
        currentLanguage(state): SupportedLocale {
            return state.language ?? 'zh-CN';
        },

        /** 当前登录的账号对象（active === true） */
        currentAccount(state): AccountInfo | null {
            return state.accounts.find((a) => a.active) ?? null;
        },

        /** 侧边栏是否折叠 */
        sidebarCollapsed(state): boolean {
            return !state.sidebarOpened;
        },
    },

    actions: {
        generateDeviceId(): string {
            this.deviceId = deviceId
            return this.deviceId
        },

        /** 是否已存在指定账号（按 username 唯一判断） */
        hasAccount(username: string): boolean {
            return this.accounts.some((a) => a.username === username);
        },

        /** 将指定账号置为唯一 active，其余账号置为非 active */
        activate(username: string) {
            this.accounts.forEach((a) => (a.active = a.username === username));
        },

        /** 设置语言：改 store + 同步 locales + 同步 <html lang> */
        async setLanguage(lang: SupportedLocale) {
            this.language = lang;
            const { i18n } = await import('@/locales');
            i18n.global.locale.value = lang;
            document.documentElement.lang = lang;
            // 语言切换后，区域名（region.name）按新语言重新本地化
            const found = resolveServerCountry(this.region.countryCode, lang);
            if (found) this.region = { ...this.region, name: found.name };
        },

        /** 设置服务器区域：传 ServerCountry 直接赋值；传 countryCode 字符串则从 miot 本地服务器列表查询 */
        async setRegion(region: ServerCountry | string) {
            if (typeof region === 'string') {
                const found = resolveServerCountry(region, this.currentLanguage);
                if (!found) throw new Error(`未知服务器区域: ${region}`);
                this.region = found;
            } else {
                this.region = region;
            }
            // 同步到客户端：machineCode 变化时走 client.switchRegion（内部按 sid 是否变化决定是否换 serviceToken）
            const client = getMiotClient();
            if (client.machineCode !== this.region.machineCode) {
                await client.switchRegion(this.region.machineCode);
            }
            if(this.region.machineCode == 'cn' && useAuthStore().session?.newDomain == null){
                useAuthStore().setNewDomain(true)
            }
        },

        /** 设置快捷开关音效开关 */
        setSwitchSound(value: boolean) {
            this.switchSound = value;
        },

        /** 设置开机自启动 */
        setAutoStart(value: boolean) {
            this.autoStart = value;
        },

        /**
         * 新增账号
         * @returns 新增账号的 username
         */
        addAccount(account: AccountInfo): string {
            if (this.hasAccount(account.username)) {
                throw new Error('该账号已存在');
            }
            // 若列表中尚无 active 账号，默认选中新增的
            const active = account.active || !this.accounts.some((a) => a.active);
            this.accounts.push({ ...account, active });
            return account.username;
        },

        /**
         * 更新账号信息
         * @param username 目标账号
         * @param patch    要更新的字段
         */
        updateAccount(
            username: string,
            patch: Partial<Omit<AccountInfo, 'username'>>
        ) {
            const target = this.accounts.find((a) => a.username === username);
            if (target) Object.assign(target, patch);
        },

        /**
         * 删除账号
         */
        removeAccount(username: string) {
            const index = this.accounts.findIndex((a) => a.username === username);
            if (index === -1) return;
            const [removed] = this.accounts.splice(index, 1);
            // 如果删除的是当前 active，切换到第一个
            if (removed.active && this.accounts.length > 0) {
                this.accounts[0].active = true;
            }
        },

        /**
         * 切换当前账号（唯一 active）
         */
        switchAccount(username: string) {
            if (!this.hasAccount(username)) {
                throw new Error('账号不存在');
            }
            this.activate(username);
        },

        /**
         * 登录成功后记录账号：保存账号密码/备注/登录凭证并置为当前账号
         * 已存在则按需更新字段（不传 password 时保留旧密码），否则新增；其余账号全部置为非 active。
         */
        setActiveAccount(username: string, password?: string, remark?: string, session?: AuthSession) {
            if (this.hasAccount(username)) {
                const patch: Partial<Omit<AccountInfo, 'username'>> = {};
                if (password !== undefined) patch.password = password;
                if (remark !== undefined) patch.remark = remark;
                if (session) patch.session = session;
                this.updateAccount(username, patch);
            } else {
                this.addAccount({ username, password: password ?? '', remark, session, active: false });
            }
            this.activate(username);
        },

        /**
         * 清空所有账号
         */
        clearAccounts() {
            this.accounts = [];
        },

        /** 切换侧边栏；传入值则直接设置，不传则取反 */
        toggleSidebar(value?: boolean) {
            this.sidebarOpened = value ?? !this.sidebarOpened;
        },

        /** 设置 go2rtc 地址（归一化，空值回退默认本机 1984） */
        setGo2RtcBase(url: string) {
            this.go2rtc.base = url.trim().replace(/\/+$/, '') || 'http://localhost:1984';
        },
    },

    persist: {
        key: 'deusmi:setting',
        pick: ['deviceId', 'language', 'region', 'switchSound', 'accounts', 'autoStart', 'sidebarOpened', 'go2rtc'],
    },
});

export default useSettingStore;
