import { defineStore } from 'pinia';
import { resetRoutes } from '@/router/helper/menu';

export interface UserInfo {
    id: string;
    name: string;
    avatar?: string;
    isVip?: boolean;
}

interface State {
    token: string;
    userInfo: UserInfo | null;
}

export const useUserStore = defineStore('user', {
    state: (): State => ({
        token: '',
        userInfo: null,
    }),

    actions: {
        async login(payload: { username: string; password: string }) {
            // TODO: 替换成真实接口
            // const { token } = await loginApi(payload);
            this.token = 'mock-token';
        },

        async fetchUserInfo() {
            // TODO: 替换成真实接口
            this.userInfo = { id: '1', name: 'Admin', isVip: true };
        },

        reset() {
            this.token = '';
            this.userInfo = null;
        },

        logout() {
            this.reset();
            resetRoutes();
        },
    },

    persist: { key: 'user', pick: ['token'] },
});