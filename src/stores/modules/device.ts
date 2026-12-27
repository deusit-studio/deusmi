import { defineStore } from 'pinia';
import { getMiotClient, loadSpecsFor, enrichDevice, type DeviceInfo, type MiotDeviceRaw } from '@deusmi/miot';
import { useHomeStore } from './home';

/** 设备模块的 State 类型 */
export interface DeviceState {
    list: DeviceInfo[] | null;
    /** 当前选中的设备（详情面板） */
    selectedDevice: DeviceInfo | null;
    /** 正在提交的设备 did（禁用对应卡片控件） */
    busyIds: Record<string, boolean>;
}

export const useDeviceStore = defineStore('device', {
    state: (): DeviceState => ({
        list: null,
        selectedDevice: null,
        busyIds: {},
    }),

    getters: {
        onlineCount(state): number {
            return state.list?.filter(device => device.isOnline).length ?? 0;
        },
        /** 当前家庭的所有设备（home.dids + roomlist[].dids 反查，非当前家庭的不显示） */
        homeDevices(state): DeviceInfo[] {
            const home = useHomeStore().currentHome;
            const list = state.list ?? [];
            if (!home) return list;
            const dids = new Set<string>(home.dids);
            for (const r of home.roomlist) for (const d of r.dids) dids.add(d);
            return list.filter((d) => dids.has(d.did));
        },
    },

    actions: {
        /** 设备是否正在提交（禁用控件，防重复提交） */
        isBusy(id: string): boolean {
            return !!this.busyIds[id];
        },

        /** 加载设备列表（spec 映射填充 properties/state/type，再按当前家庭过滤显示） */
        async load() {
            const raw = (await getMiotClient().home.deviceList()).result?.list ?? [];
            // 设备定位（room/home name）
            const homes = useHomeStore().list;
            const locMap = new Map<string, { roomName: string; roomId?: string; homeId?: string; homeName?: string }>();
            for (const h of homes) {
                for (const r of h.roomlist ?? []) {
                    for (const d of r.dids ?? []) locMap.set(d, { roomName: r.name, roomId: r.id, homeId: h.id, homeName: h.name });
                }
            }
            await loadSpecsFor(raw as MiotDeviceRaw[]);
            this.list = raw.map((r) => enrichDevice(r, locMap.get(r.did) ?? { roomName: 'Unknown' }));
        },

        /** 乐观更新设备状态并提交（patch 为 { [prop.key]: value }） */
        async updateDeviceState(id: string, patch: Record<string, number | boolean | string>) {
            const device = this.list?.find((d) => d.did === id);
            const model = device?.model ?? '';
            // 乐观更新本地快照
            if (this.list && device && device.state) {
                const i = this.list.findIndex((d) => d.did === id);
                if (i >= 0) this.list[i] = { ...this.list[i], state: { ...this.list[i].state, ...patch } };
            }
            if (this.selectedDevice?.did === id && this.selectedDevice.state) {
                this.selectedDevice = { ...this.selectedDevice, state: { ...this.selectedDevice.state, ...patch } };
            }
            this.busyIds[id] = true;
            try {
                await getMiotClient().device.setDeviceState(id, patch, model);
            } finally {
                this.busyIds[id] = false;
            }
        },

        selectDevice(device: DeviceInfo | null) {
            this.selectedDevice = device;
        },

        /** 从设备列表移除（本地 UI 操作，云端删除走独立接口） */
        removeDevice(id: string) {
            if (this.list) {
                this.list = this.list.filter((d) => d.did !== id);
            }
            if (this.selectedDevice?.did === id) this.selectedDevice = null;
        },

        /** 重命名设备（云端操作） */
        async renameDevice(id: string, name: string) {
            await getMiotClient().home.renameDevice({ did: id, name });
            const d = this.list?.find((x) => x.did === id);
            if (d) d.name = name;
            if (this.selectedDevice?.did === id) this.selectedDevice = { ...this.selectedDevice, name };
        },
    },

    persist: {
        key: 'deusmi:device',
        pick: ['list'],
    },
});
