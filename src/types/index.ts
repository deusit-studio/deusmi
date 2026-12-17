/** 设备类型 */
export type DeviceType =
  | 'light'
  | 'switch'
  | 'plug'
  | 'sensor'
  | 'climate'
  | 'curtain'
  | 'vacuum'
  | 'camera'
  | 'other';

export interface Device {
  id: string;
  name: string;
  model: string; // 型号，如 zhimi.light.fan1
  type: DeviceType;
  room: string;
  /** 房间 id（来自 /homeroom/gethome，未分配时为空） */
  roomId?: string;
  /** 家庭 id */
  homeId?: string;
  /** 家庭名称 */
  homeName?: string;
  /** 局域网 IP（来自 device_list 的 localip，用于 go2rtc 摄像头拉流） */
  localIp?: string;
  online: boolean;
  /** 语义能力（power/brightness/… 的派生快照，供旧视图/dashboard 使用） */
  props: DeviceProps;
  /** 完整 MiOT 属性列表，驱动详情弹窗与卡片的动态控件 */
  properties: DeviceProperty[];
  /** 当前值快照，key 为 `${siid}.${piid}` */
  state: Record<string, number | boolean | string>;
}

/** 设备能力描述，驱动详情弹窗的动态表单（由 MiOT spec 动态派生） */
export interface DeviceProps {
  power?: boolean; // 开关
  brightness?: { min: number; max: number }; // 亮度
  colorTemp?: { min: number; max: number }; // 色温
  mode?: string[]; // 模式列表
  humidity?: boolean;
  temperature?: boolean;
}

/** MiOT 属性格式 → 应用控件类型 */
export type DevicePropertyType = 'bool' | 'number' | 'string';

export interface PropertyEnumValue {
  value: number | string;
  label: string;
  /** 中文标签（来自 multiLanguage zh_cn，缺失时回退英文 label） */
  zhLabel?: string;
}

/**
 * 单个 MiOT 属性（service.property）对应的应用控件描述。
 * 由 miot-spec.org 的 instance JSON 动态解析生成，覆盖所有小米设备的可读写属性。
 */
export interface DeviceProperty {
  /** 稳定 key：`${siid}.${piid}`，同时是 state 的键 */
  key: string;
  siid: number;
  piid: number;
  /** 归一化语义：power/brightness/colorTemp/mode/fanLevel/targetTemp/temperature/humidity/swing/position，其余为 'prop' */
  kind: string;
  /** 人类可读名称（spec description，UI 层优先按 kind 走 i18n） */
  name: string;
  /** 中文名称（来自 miot-spec.org multiLanguage zh_cn，缺失时回退英文） */
  zhName?: string;
  type: DevicePropertyType;
  writable: boolean;
  readable: boolean;
  unit?: string;
  /** number 属性的原始值范围（来自 value-range） */
  min?: number;
  max?: number;
  step?: number;
  /** enum 属性可选值（来自 value-list） */
  values?: PropertyEnumValue[];
  /** 亮度等做了归一化的属性，展示给用户的应用层范围（如 1–100%） */
  appMin?: number;
  appMax?: number;
  appStep?: number;
}

export interface Room {
  id: number;
  name: string;
  dids: string[];
}

export interface Home {
  id: number;
  name: string;
  rooms: Room[];
  /** 家庭坐标（/homeroom/gethome 的 latitude/longitude，用于按「离当前设备最近」排序默认家庭） */
  latitude?: number;
  longitude?: number;
}

export interface DeviceTab {
  key: string;
  label: 'all' | 'online' | 'offline';
}

export interface Scene {
  id: string;
  name: string;
  icon: string;
  enabled: boolean;
  deviceIds: string[];
}

export interface NotificationItem {
  id: string;
  title: string;
  content: string;
  time: string; // ISO 时间
  read: boolean;
  level: 'info' | 'warn' | 'error';
}

/** 小米 API 凭据 */
export interface MiCredential {
  cUserId?: string;
  passToken?: string;
  serviceToken?: string;
  ssecurity?: string;
  userId?: string;
  region?: string;
}

/** 小米登录凭证（抽象，真实接口对接时填充） */
export interface AuthSession {
  /** 登录方式 */
  mode: 'qr' | 'password';
  /** 凭证字段（cookie / token / ssecurity 等） */
  credential: MiCredential;
  loginTime: string;
  newDomain: boolean;
}

export interface UserProfile {
  account?: string;
  nickName?: string;
  icon?: string;
  region?: string;
  safeEmail?: string;
  safePhone?: string;
  userId: string;
}

export type ViewKey = 'dashboard' | 'devices' | 'scenes' | 'notifications' | 'settings';
