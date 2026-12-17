import { ref } from 'vue';
import { defineStore } from 'pinia';
import type { DeviceInfo } from '@deusmi/miot';

/**
 * 摄像头实时画面会话状态（瞬时，不持久化）。
 * go2rtc 地址等持久化配置统一放在 setting store 的 go2rtc 段。
 */
export const useCameraStore = defineStore('camera', () => {
  /** 当前正在观看的摄像头 */
  const liveCamera = ref<DeviceInfo | null>(null);

  function open(camera: DeviceInfo) {
    liveCamera.value = camera;
  }

  function close() {
    liveCamera.value = null;
  }

  return { liveCamera, open, close };
});
