import { defineStore } from 'pinia';
import { currentPosition, getDistance } from '@/utils/tools';
import { useDeviceStore } from './device';
import { getMiotClient, type HomeInfo, type RoomInfo, type HomeEnvData, type EnvInfo, type CityEnvInfo, type UnionOrder } from '@deusmi/miot';

/** 房间（内联附加 smh.get_home_env_data 返回的 env_info，不改 SDK 的 RoomInfo） */
type RoomWithEnv = RoomInfo & { env_info?: EnvInfo };

/** 家庭（内联附加 smh.get_home_env_data 返回的 env_info / city_env_info，不改 SDK 的 HomeInfo） */
type HomeWithEnv = HomeInfo & {
    env_info?: EnvInfo;
    city_env_info?: CityEnvInfo;
    roomlist: RoomWithEnv[];
};

export interface HomeState {
    list: HomeWithEnv[];
    /** 当前选中家庭 id */
    currentHomeId: string | number | null;
    /** 当前选中房间 id */
    currentRoomId: string | number | null;
    /** 离当前设备最近的家庭 id */
    nearestHomeId: string | number | null;
    /** get_union_order 结果（front_order_v2 等排序数据） */
    unionOrder: { info: Array<{ home_id: number | string; front_order_v2?: (number | string)[] }> } | null;
}

/**
 * 按 union_order 排序家庭下的房间与每房间设备：
 *   - 房间按 room_order_v2（回退 room_order）的顺序排，不在排序表中的房间保持原序沉底；
 *   - 房间 dids：did_order 为 null/undefined 时保持房间原有设备顺序；否则按 did_order 顺序
 *     重排，未在 did_order 中出现的 did 保持原相对顺序追加在后。
 */
function sortRooms(home: HomeInfo, order: UnionOrder | undefined): HomeInfo {
    if (!order) return home;
    const roomOrder = order.room_order_v2 ?? order.room_order ?? [];
    const idxByRoom = new Map<string, number>(roomOrder.map((r, i) => [String(r.room_id), i]));
    const didOrderByRoom = new Map<string, (number | string)[]>();
    for (const r of roomOrder) {
        if (r.did_order != null) didOrderByRoom.set(String(r.room_id), r.did_order);
    }
    const roomlist = [...home.roomlist].sort(
        (a, b) => (idxByRoom.get(String(a.id)) ?? Number.MAX_SAFE_INTEGER) - (idxByRoom.get(String(b.id)) ?? Number.MAX_SAFE_INTEGER),
    );
    return {
        ...home,
        roomlist: roomlist.map((room) => {
            const order = didOrderByRoom.get(String(room.id));
            if (!order) return room;
            const dids = room.dids ?? [];
            const inOrder = new Set(order.map(String));
            const ordered = order.filter((d) => dids.includes(String(d))).map(String);
            const rest = dids.filter((d) => !inOrder.has(String(d)));
            return { ...room, dids: [...ordered, ...rest] };
        }),
    };
}

/** 返回离当前设备最近的家庭 id；无坐标/定位不可用时返回 null */
async function resolveNearestHome(homes: HomeInfo[]): Promise<string | null> {
    const postion = await currentPosition();
    if (!postion) return null;
    let bestId: string | null = null;
    let bestDist = Infinity;
    for (const home of homes) {
        if (home.latitude == null || home.longitude == null) continue;
        const distance = getDistance(postion.lat, postion.lng, home.latitude, home.longitude);
        if (distance < bestDist) {
            bestDist = distance;
            bestId = home.id;
        }
    }
    return bestId;
}

export const useHomeStore = defineStore('home', {
    state: (): HomeState => ({
        list: [],
        nearestHomeId: null,
        currentHomeId: null,
        currentRoomId: null,
        unionOrder: null,
    }),

    getters: {
        currentHome(state): HomeWithEnv | null {
            return state.list.find((home) => home.id === state.currentHomeId) ?? state.list[0] ?? null;
        },
        /** 当前家庭的 front_order_v2（全屋 tab 展示的设备 did 顺序，null = 无排序数据） */
        frontOrder(state): string[] | null {
            const info = state.unionOrder?.info?.find((o) => String(o.home_id) === String(state.currentHomeId));
            return info?.front_order_v2?.map(String) ?? null;
        },
        rooms(): RoomWithEnv[] {
            return this.currentHome?.roomlist ?? [];
        },
    },

    actions: {
        /** 拉取家庭列表并初始化默认家庭 / 房间 */
        async load() {
            try {
                // 一次获取所有家庭的房间排序（info[] 每条一个家庭：home_id + room_order）
                const homelist = (await getMiotClient().homeroom.getHome()).result?.homelist ?? [];

                // console.log(1111)
                // console.log(await getMiotClient().homeroom.getDevRoomPage())
                // console.log(await getMiotClient().homeroom.addHome({name:'test'}))
                // console.log(await getMiotClient().homeroom.getHome({limit:3}))
                // console.log(await getMiotClient().homeroom.getHome({limit:1}))
                // console.log(await getMiotClient().homeroom.getHomePage({start_id:1023842314}))
                //  console.log(await getMiotClient().smh.getHomeDataNew( {home_id:'739001696385'}))
                // console.log(await getMiotClient().smh.getOfflineDeviceList( {home_id:'739001696385'}))
                // console.log(await getMiotClient().smh.getDashboardStatus( {home_id:'739001696385'}))
                // console.log(1111)

                const orderList = (await getMiotClient().home.getUnionOrder({ home_id: homelist.map(home => Number(home.id)), owner_uid: homelist[0]?.uid ?? '' })).result?.info ?? [];

                // 每个家庭按 union_order 排序；did_order 为 null 的房间保持原设备顺序
                const orderByHome = new Map<string, UnionOrder>();
                for (const order of orderList) {
                    if (order.home_id != null) orderByHome.set(String(order.home_id), order);
                }

                // 附加环境数据（每家庭一次 get_home_env_data，失败的家庭静默跳过）
                const envByHome = new Map<string, HomeEnvData>();
                await Promise.all(homelist.map(async (h) => {
                    if (!h.uid) return;
                    try {
                        const env = (await getMiotClient().smh.getHomeEnvData({ home_id: h.id, owner_id: h.uid })).result;
                        if (env) envByHome.set(String(h.id), env);
                    } catch { /* 单个家庭环境数据失败不影响整体 */ }
                }));

                this.list = homelist.map((h) => {
                    const home = sortRooms(h, orderByHome.get(String(h.id)));
                    const env = envByHome.get(String(h.id));
                    if (!env) return home;
                    return {
                        ...home,
                        env_info: env.home_data?.env_info,
                        city_env_info: env.home_data?.city_env_info,
                        roomlist: home.roomlist.map((r) => {
                            const roomEnv = (env.room_data ?? []).find((x) => String(x.room_id) === String(r.id))?.env_info;
                            return roomEnv ? { ...r, env_info: roomEnv } : r;
                        }),
                    };
                });
            } catch (e) {
                console.warn('[deusmi] get_union_order failed, keep server room order:', e);
            }

            // 是否需要走「默认家庭」逻辑
            const needDefault = this.currentHomeId == null || !this.list.some((home) => home.id === this.currentHomeId);

            // 异步计算「离当前设备最近的家庭」
            this.nearestHomeId = 0;
            if (this.list.length > 1) {
                resolveNearestHome(this.list).then((id) => {
                    this.nearestHomeId = id;
                    if (needDefault && id != null && this.currentHomeId === this.list[0]?.id) {
                        this.setHome(id);
                    }
                }).catch(() => { });
            }

            // 默认房屋优先级：上次保存的选择（persist 恢复的 currentHomeId）→ 第一个
            if (needDefault) {
                this.setHome(this.list[0]?.id ?? null);
            }

            // 当前房间在当前家庭中不存在时默认选中全屋（currentRoomId = null）
            const cur = this.list.find((h) => h.id === this.currentHomeId);
            if (this.currentRoomId == null || !cur?.roomlist.some((r) => r.id === this.currentRoomId)) {
                this.currentRoomId = null;
            }
        },

        setHome(id: string) {
            if (id === this.currentHomeId) return;
            this.currentHomeId = id;
            this.currentRoomId = null;
            // 同步获取设备列表
            useDeviceStore().load();
        },

        setRoom(id: string | number | null) {
            this.currentRoomId = id;
        },
    },

    persist: {
        key: 'deusmi:home',
        pick: ['list', 'currentHomeId', 'currentRoomId'],
    },
});