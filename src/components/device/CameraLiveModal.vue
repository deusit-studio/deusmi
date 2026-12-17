<script setup lang="ts">
import { ref, computed, watch, nextTick, onBeforeUnmount } from 'vue';
import { NModal, NButton, NInput, NSpin, NTag, NText } from 'naive-ui';
import Hls from 'hls.js';
import { save } from '@tauri-apps/plugin-dialog';
import { writeFile } from '@tauri-apps/plugin-fs';
import { useI18n } from '../../composables/useI18n';
import { useSettingStore } from '../../stores/modules/setting';
import { useAuthStore } from '../../stores/modules/auth';
import { useDeviceStore } from '../../stores/modules/device';
import { hlsUrl, streamNameFor, h264StreamName, waitForHlsReady, ensureGo2Rtc, buildConfig, rotateCamera } from '../../services/go2rtc';
import type { DeviceInfo } from '@deusmi/miot';
import { isTauri } from '@/utils/env';
import { invoke } from '@tauri-apps/api/core';

const props = defineProps<{ camera: DeviceInfo | null }>();
const emit = defineEmits<{ (e: 'close'): void }>();

const { t } = useI18n();
const settingStore = useSettingStore();
const auth = useAuthStore();
const devicesStore = useDeviceStore();
// 离散 API：无需 NMessageProvider 包裹即可弹提示
const message = window.$message;

type LiveStatus = 'connecting' | 'playing' | 'offline' | 'no-stream' | 'unreachable' | 'not-local' | 'error';

const videoEl = ref<HTMLVideoElement | null>(null);
const status = ref<LiveStatus>('connecting');
const errorMsg = ref('');
const copied = ref(false);

/** 加载阶段提示文字：连接/转码/缓冲三个阶段，替代原来干巴巴的一个 spinner */
type StageKey = 'starting' | 'transcoding' | 'buffering';
const stage = ref<StageKey>('starting');

// 加载阶段 → 分步清单：按顺序展示，当前步高亮、已完成打勾、待完成置灰
const stageOrder: StageKey[] = ['starting', 'transcoding', 'buffering'];
const stageIndex = computed(() => stageOrder.indexOf(stage.value));
const stageLabels = computed(() => [t('camera.stageStarting'), t('camera.stageTranscoding'), t('camera.stageBuffering')]);

// —— 录屏状态 ——
const recording = ref(false);
const recordingSecs = ref(0);
const recCamName = ref('camera');
let mediaRecorder: MediaRecorder | null = null;
let recordedChunks: BlobPart[] = [];
let recTimer: ReturnType<typeof setInterval> | null = null;

// —— 直播时长（播放中角标） ——
const playingSecs = ref(0);
let playingTimer: ReturnType<typeof setInterval> | null = null;

// —— 云台旋转状态 ——
const ptzBusy = ref(false);

// 拖动旋转：在画面上按住并滑动即可控制方向（模拟米家 App 的手势）
let dragAnchor: { x: number; y: number } | null = null;
const DRAG_STEP = 40; // 每滑动约 40px 触发一次方向指令，滑得更远则连续触发

const streamName = computed(() => (props.camera ? streamNameFor(props.camera) : ''));
// 播放用 H264 转码流（原始 xiaomi 流为 H265，WebView2 无法解码会黑屏）
const playStreamName = computed(() => (props.camera ? h264StreamName(props.camera) : ''));

/** 录制时长 mm:ss */
const recTime = computed(() => {
  const s = recordingSecs.value;
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
});

/** 直播时长 mm:ss（播放中角标用） */
const playingTime = computed(() => {
  const s = playingSecs.value;
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
});

let hls: Hls | null = null;
// 每次 start() 的取消令牌：关闭/重开弹窗时 abort，掐断仍在 await 的轮询，避免残留拉流
let abortCtrl: AbortController | null = null;
// 自动重试上限（go2rtc 冷启动/重启窗口内的瞬态失败），成功加载后清零
let startAttempts = 0;
const MAX_START_ATTEMPTS = 3;

function destroy() {
  // 关闭弹窗时若仍在录制，先停止并保存，避免丢录像
  if (recording.value) stopRecording();
  stopPlayingTimer();
  abortCtrl?.abort();
  abortCtrl = null;
  if (hls) {
    hls.destroy();
    hls = null;
  }
}

function startPlayingTimer() {
  stopPlayingTimer();
  playingSecs.value = 0;
  playingTimer = setInterval(() => playingSecs.value++, 1000);
}

function stopPlayingTimer() {
  if (playingTimer) {
    clearInterval(playingTimer);
    playingTimer = null;
  }
}

/** 用户手动重试：清零自动重试计数，给足一次完整机会 */
function retry() {
  startAttempts = 0;
  start();
}

async function start() {
  destroy();
  abortCtrl = new AbortController();
  const signal = abortCtrl.signal;
  status.value = 'connecting';
  stage.value = 'starting';
  errorMsg.value = '';

  const cam = props.camera;
  if (!cam) return;

  // 等待 v-if="camera" 渲染出 <video> 后再取引用
  await nextTick();
  const video = videoEl.value;
  if (!video) return;

  if (!cam.online) {
    status.value = 'offline';
    return;
  }

  // 摄像头不在同一局域网时，直接给出原因，而不是转圈等到超时。
  // 仅对本机 go2rtc（Tauri 内嵌 sidecar）做网段判断；远程 go2rtc（Web）无法得知其所在网段，跳过。
  if (!cam.localIp || cam.localIp === '<camera-lan-ip>') {
    status.value = 'not-local';
    errorMsg.value = t('camera.noLocalIp');
    return;
  }
  if (isTauri) {
    const myIp = await myLocalIp();
    if (myIp && !sameSubnet(myIp, cam.localIp)) {
      status.value = 'not-local';
      errorMsg.value = t('camera.notSameLan', { ip: cam.localip });
      return;
    }
  }

  // 确保 go2rtc 就绪：本地自动启动打包的 sidecar 并写配置，远程则仅等待。
  // Web 端（非 Tauri）没有 sidecar，同样走「仅轮询等待」——只要 go2rtc 已在运行即可浏览直播。
  try {
    const config = buildConfig(auth.session, (devicesStore.list ?? []).filter((d) => d.type === 'camera'));
    await ensureGo2Rtc(settingStore.go2rtc.base, config, signal);
  } catch (e) {
    if (signal.aborted) return;
    status.value = 'unreachable';
    errorMsg.value = e instanceof Error ? e.message : String(e);
    return;
  }

  // ensureGo2Rtc 可能耗时数秒（本地启动/重启 sidecar），期间用户可能已关闭弹窗，需重新校验
  if (signal.aborted) return;

  // 等转码流真正可播（直接轮询 m3u8，直到返回 200 才放行，避免 hls.js 拿到冷启动 404）。
  // 这一步覆盖 ffmpeg → 内网 RTSP → 摄像头 cs2 P2P 握手整条转码链的冷启动（10~20 秒）。
  stage.value = 'transcoding';
  const ready = await waitForHlsReady(settingStore.go2rtc.base, playStreamName.value, 30000, signal);
  // waitForHlsReady 最长 30s（轮询转码链冷启动），期间用户可能已关闭弹窗，重新校验
  if (signal.aborted) return;
  if (!ready) {
    if (startAttempts < MAX_START_ATTEMPTS) {
      startAttempts++;
      setTimeout(() => start(), 800);
      return;
    }
    status.value = 'no-stream';
    return;
  }

  const url = hlsUrl(settingStore.go2rtc.base, playStreamName.value);

  if (Hls.isSupported()) {
    stage.value = 'buffering';
    hls = new Hls({
      liveDurationInfinity: true,
      lowLatencyMode: true,
      // 冷启动时 ffmpeg 转码链（ffmpeg → 内网 RTSP → 摄像头 cs2 P2P 握手）需要 10~20 秒，
      // 默认 10s 的 manifest 超时会让 hls.js 直接报 manifestLoadError，这里放宽超时与重试次数。
      manifestLoadingTimeOut: 30000,
      manifestLoadingMaxRetry: 3,
      manifestLoadingRetryDelay: 1000,
      levelLoadingTimeOut: 30000,
      levelLoadingMaxRetry: 6,
      levelLoadingRetryDelay: 1000,
      fragLoadingTimeOut: 30000,
      fragLoadingMaxRetry: 6,
    });

    hls.loadSource(url);
    hls.attachMedia(video);

    hls.on(Hls.Events.MANIFEST_PARSED, () => {
      startAttempts = 0;
      status.value = 'playing';
      startPlayingTimer();
      video.play().catch(() => {
        /* 自动播放被拦时，用户点视频区域手动播放 */
      });
    });
    hls.on(Hls.Events.ERROR, (_evt, data) => {
      if (data.fatal) {
        if (startAttempts < MAX_START_ATTEMPTS) {
          startAttempts++;
          errorMsg.value = `${data.type} / ${data.details}`;
          setTimeout(() => start(), 800);
          return;
        }
        status.value = 'error';
        errorMsg.value = `${data.type} / ${data.details}`;
        destroy();
      }
    });
  } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
    // Safari 原生 HLS（Windows WebView2 走不到这里，仅为完整性保留）
    video.src = url;
    status.value = 'playing';
  } else {
    status.value = 'error';
    errorMsg.value = 'HLS not supported';
  }
}

watch(
  () => props.camera,
  (c) => {
    startAttempts = 0;
    if (c) start();
    else destroy(); // 关闭弹窗时停止拉流
  },
  { immediate: true, flush: 'post' }
);

onBeforeUnmount(destroy);

// ---------------------------------------------------------------------------
// 录屏（MediaRecorder 捕获 <video> 渲染流 → WebM，经原生保存对话框落盘）
// ---------------------------------------------------------------------------

function pickMimeType(): string {
  // 优先 MP4（用户要求 mp4 输出）。WebView2/Chromium 126+ 的 MediaRecorder 支持 H.264 MP4 封装。
  const candidates = [
    'video/mp4;codecs=avc1.42E01E',
    'video/mp4;codecs=avc1',
    'video/mp4',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  for (const m of candidates) if (MediaRecorder.isTypeSupported(m)) return m;
  return '';
}

function startRecording() {
  const video = videoEl.value;
  if (!video || status.value !== 'playing') {
    message.warning(t('camera.recNotReady'));
    return;
  }
  const capture = (video as HTMLVideoElement & { captureStream?: () => MediaStream }).captureStream;
  if (!capture) {
    message.warning(t('camera.recNotReady'));
    return;
  }
  try {
    const stream = capture.call(video);
    const mime = pickMimeType();
    try {
      mediaRecorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    } catch {
      // 摄像头画面无法编码成 H.264 MP4 时回退 WebM
      mediaRecorder = new MediaRecorder(stream, MediaRecorder.isTypeSupported('video/webm') ? { mimeType: 'video/webm' } : undefined);
    }
    recordedChunks = [];
    recCamName.value = props.camera?.name || 'camera';
    mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) recordedChunks.push(e.data);
    };
    mediaRecorder.onstop = finalizeRecording;
    mediaRecorder.start(1000); // 每秒吐一个 chunk，避免整段录像缓冲在内存
    recording.value = true;
    recordingSecs.value = 0;
    recTimer = setInterval(() => recordingSecs.value++, 1000);
  } catch (e) {
    console.warn('[deusmi] recording start failed:', e);
    message.error(t('camera.recFailed'));
  }
}

function stopRecording() {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    mediaRecorder.stop();
  }
}

async function finalizeRecording() {
  if (recTimer) {
    clearInterval(recTimer);
    recTimer = null;
  }
  recording.value = false;

  const mime = mediaRecorder?.mimeType || 'video/webm';
  const ext = mime.includes('mp4') ? 'mp4' : 'webm';
  const blob = new Blob(recordedChunks, { type: mime });
  recordedChunks = [];
  mediaRecorder = null;
  if (blob.size === 0) {
    message.warning(t('camera.recEmpty'));
    return;
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const safeName = recCamName.value.replace(/[\\/:*?"<>|]/g, '').trim() || 'camera';
  const defaultName = `deusmi-${safeName}-${stamp}.${ext}`;

  if (isTauri) {
    try {
      const path = await save({
        defaultPath: defaultName,
        filters: [{ name: ext === 'mp4' ? 'MP4' : 'WebM', extensions: [ext] }],
      });
      if (!path) return; // 用户取消保存
      const bytes = new Uint8Array(await blob.arrayBuffer());
      await writeFile(path, bytes);
      message.success(t('camera.savedTo', { path }));
    } catch (e) {
      console.warn('[deusmi] recording save failed:', e);
      message.error(t('camera.recSaveFailed'));
    }
  } else {
    // 浏览器回退：直接触发下载
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = defaultName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    message.success(t('camera.savedTo', { path: defaultName }));
  }
}

// ---------------------------------------------------------------------------
// go2rtc 配置复制
// ---------------------------------------------------------------------------

async function copyConfig() {
  const cameras = (devicesStore.list ?? []).filter((d) => d.type === 'camera');
  const cfg = buildConfig(auth.session, cameras);
  const ok = await copyText(cfg);
  copied.value = ok;
  if (ok) setTimeout(() => (copied.value = false), 2000);
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* 回退到 execCommand */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// 云台旋转（经 go2rtc 活动 P2P 连接下发 MISS cmdMotorReq 0x112：1=左 2=右 3=上 4=下）
// ---------------------------------------------------------------------------

async function rotate(direction: 1 | 2 | 3 | 4) {
  if (ptzBusy.value) return;
  ptzBusy.value = true;
  try {
    await rotateCamera(settingStore.go2rtc.base, streamName.value, direction);
  } catch (e) {
    message.error(`${t('camera.ptzFailed')}：${e instanceof Error ? e.message : String(e)}`);
  } finally {
    ptzBusy.value = false;
  }
}

// —— 拖动旋转（在画面上按住滑动，模拟米家 App 手势） ——
function onPointerDown(e: PointerEvent) {
  if (status.value !== 'playing') return;
  dragAnchor = { x: e.clientX, y: e.clientY };
  (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
}

function onPointerMove(e: PointerEvent) {
  if (!dragAnchor) return;
  const dx = e.clientX - dragAnchor.x;
  const dy = e.clientY - dragAnchor.y;
  if (Math.hypot(dx, dy) < DRAG_STEP) return;
  // 主导轴定方向：水平→左/右，垂直→上/下。
  // 与米家 App 手势一致：向哪个方向滑动，画面就朝哪个方向「推」，即镜头反向转动
  //（滑动方向与镜头转动方向相反，故 dx>0 向右滑 → 镜头向左 = 1，dy>0 向下滑 → 镜头向上 = 3）。
  const dir: 1 | 2 | 3 | 4 = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 1 : 2) : (dy > 0 ? 3 : 4);
  rotate(dir);
  // 以当前点为新锚点，继续拖动可连续触发
  dragAnchor = { x: e.clientX, y: e.clientY };
}

function onPointerUp(e: PointerEvent) {
  dragAnchor = null;
  (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId);
}

// —— 局域网判断（用于「摄像头不在同一网络」的提前提示） ——

/** 取本机出站网卡的局域网 IPv4（经 Tauri Rust 命令；非 Tauri 或失败返回 null） */
async function myLocalIp(): Promise<string | null> {
  if (!isTauri) return null;
  try {
    const ip = await invoke<string | null>('local_ip');
    return ip && ip !== '0.0.0.0' ? ip : null;
  } catch {
    return null;
  }
}

/** 按 /24 网段比较两个 IPv4 是否同网段；任一非 4 段 IPv4 则视为无法比较（放行） */
function sameSubnet(a: string, b: string): boolean {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  if (pa.length !== 4 || pb.length !== 4 || pa.some(Number.isNaN) || pb.some(Number.isNaN)) return true;
  return pa[0] === pb[0] && pa[1] === pb[1] && pa[2] === pb[2];
}
</script>

<template>
  <NModal
    :show="!!camera"
    :on-update:show="(v: boolean) => { if (!v) emit('close'); }"
    :mask-closable="true"
    preset="card"
    :title="camera?.name ?? ''"
    style="width: 640px"
  >
    <template #header-extra>
      <NTag :type="camera?.online ? 'success' : 'default'" size="small">
        {{ camera?.online ? t('common.online') : t('common.offline') }}
      </NTag>
    </template>

    <div v-if="camera" class="space-y-3">
      <div class="relative bg-black rounded-xl overflow-hidden" style="aspect-ratio: 16 / 9">
        <video
          ref="videoEl"
          class="w-full h-full cursor-grab active:cursor-grabbing touch-none select-none"
          autoplay
          muted
          playsinline
          @click="status === 'playing' && videoEl?.play()"
          @pointerdown="onPointerDown"
          @pointermove="onPointerMove"
          @pointerup="onPointerUp"
          @pointercancel="onPointerUp"
        />

        <!-- 直播中角标（磨砂红点 + 时长，延续连接阶段的进度感） -->
        <div
          v-if="status === 'playing'"
          class="absolute top-2 left-2 flex items-center gap-1.5 rounded-full px-2.5 py-1 text-white bg-black/50 backdrop-blur-md border border-white/15"
        >
          <span class="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
          <span class="text-xs font-medium">{{ t('camera.live') }}</span>
          <span class="text-xs font-mono tabular-nums opacity-80">{{ playingTime }}</span>
        </div>

        <!-- 状态覆盖层（磨砂玻璃：彩色渐变光斑 + 模糊，替代原来的纯黑） -->
        <div v-if="status !== 'playing'" class="absolute inset-0 flex items-center justify-center p-4 overflow-hidden">
          <div class="absolute inset-0 bg-gradient-to-br from-slate-900/70 via-slate-800/50 to-slate-900/70 backdrop-blur-xl"></div>
          <div class="absolute -top-16 -left-16 w-56 h-56 rounded-full bg-sky-500/25 blur-3xl"></div>
          <div class="absolute -bottom-16 -right-16 w-56 h-56 rounded-full bg-indigo-500/25 blur-3xl"></div>

          <div class="relative w-full max-w-sm rounded-2xl border border-white/15 bg-white/10 backdrop-blur-2xl shadow-2xl px-6 py-5 text-white text-center">
            <template v-if="status === 'connecting'">
              <NSpin class="mb-4" />
              <ul class="space-y-2.5 text-left">
                <li
                  v-for="(label, i) in stageLabels"
                  :key="i"
                  class="flex items-center gap-2.5 text-sm transition-colors"
                >
                  <span v-if="i < stageIndex" class="text-emerald-400 leading-none">✓</span>
                  <span v-else-if="i === stageIndex" class="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse" />
                  <span v-else class="w-1.5 h-1.5 rounded-full bg-white/20" />
                  <span :class="i === stageIndex ? 'text-white font-medium' : i < stageIndex ? 'text-emerald-300/90' : 'text-white/40'">
                    {{ label }}
                  </span>
                </li>
              </ul>
            </template>
            <template v-else>
              <div class="text-3xl mb-2">📷</div>
              <NText depth="3" style="color: rgba(255,255,255,0.85)">
                <template v-if="status === 'offline'">{{ t('camera.offline') }}</template>
                <template v-else-if="status === 'unreachable'">{{ t('camera.unreachable') }}</template>
                <template v-else-if="status === 'no-stream'">{{ t('camera.noStream', { name: streamName }) }}</template>
                <template v-else-if="status === 'not-local'">
                  {{ t('camera.notLocal') }}
                  <div v-if="errorMsg" class="mt-1.5 text-xs opacity-70">{{ errorMsg }}</div>
                </template>
                <template v-else-if="status === 'error'">{{ t('camera.playFailed') }}<span v-if="errorMsg" class="opacity-70"> — {{ errorMsg }}</span></template>
              </NText>
            </template>
          </div>
        </div>

        <!-- 录制中角标（磨砂红点） -->
        <div
          v-if="recording"
          class="absolute top-2 right-2 flex items-center gap-1.5 rounded-full px-2.5 py-1 text-white bg-black/50 backdrop-blur-md border border-white/15"
        >
          <span class="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
          <span class="text-xs font-mono tabular-nums">REC {{ recTime }}</span>
        </div>

        <!-- 方向键 D-pad（右下角磨砂，默认半透明、悬停显形；也可直接滑动画面控制方向） -->
        <div
          v-if="status === 'playing'"
          class="absolute bottom-3 right-3 opacity-80 hover:opacity-100 transition-opacity duration-200"
        >
          <div class="grid grid-cols-3 grid-rows-3 gap-1 p-1.5 rounded-2xl bg-black/45 backdrop-blur-md border border-white/15 shadow-lg">
            <button
              class="col-start-2 row-start-1 w-9 h-9 rounded-full flex items-center justify-center text-white bg-white/10 hover:bg-white/30 border border-white/10 text-base leading-none transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              :disabled="ptzBusy"
              :title="t('camera.ptzUp')"
              @click="rotate(3)"
            >↑</button>
            <button
              class="col-start-1 row-start-2 w-9 h-9 rounded-full flex items-center justify-center text-white bg-white/10 hover:bg-white/30 border border-white/10 text-base leading-none transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              :disabled="ptzBusy"
              :title="t('camera.ptzLeft')"
              @click="rotate(1)"
            >←</button>
            <span class="col-start-2 row-start-2 w-9 h-9 rounded-full bg-white/5" aria-hidden="true" />
            <button
              class="col-start-3 row-start-2 w-9 h-9 rounded-full flex items-center justify-center text-white bg-white/10 hover:bg-white/30 border border-white/10 text-base leading-none transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              :disabled="ptzBusy"
              :title="t('camera.ptzRight')"
              @click="rotate(2)"
            >→</button>
            <button
              class="col-start-2 row-start-3 w-9 h-9 rounded-full flex items-center justify-center text-white bg-white/10 hover:bg-white/30 border border-white/10 text-base leading-none transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              :disabled="ptzBusy"
              :title="t('camera.ptzDown')"
              @click="rotate(4)"
            >↓</button>
          </div>
        </div>
      </div>

      <NText v-if="status === 'no-stream' || status === 'unreachable'" depth="3" style="font-size: 12px">
        {{ t('camera.setupHint') }}
      </NText>

      <!-- 控制区（磨砂玻璃面板）：浅色模式用浅灰底，避免白底白字看不见 -->
      <div class="rounded-xl border border-slate-200/70 dark:border-white/15 bg-slate-100/70 dark:bg-white/5 backdrop-blur-xl p-3 space-y-3">
        <div class="flex items-center gap-2">
          <NInput
            :value="settingStore.go2rtc.base"
            size="small"
            class="flex-1"
            :placeholder="t('camera.go2rtcAddress')"
            @update:value="(v: string) => settingStore.setGo2RtcBase(v)"
          />
          <NButton size="small" :type="copied ? 'success' : 'default'" @click="copyConfig">
            {{ copied ? t('camera.configCopied') : t('camera.copyConfig') }}
          </NButton>
        </div>

        <div class="flex items-center justify-between">
          <NButton
            size="small"
            :type="recording ? 'error' : 'default'"
            @click="recording ? stopRecording() : startRecording()"
          >
            <span class="flex items-center gap-1.5">
              <span v-if="!recording" class="w-2 h-2 rounded-full bg-current opacity-80" />
              <span v-else class="w-2 h-2 rounded-full bg-current animate-pulse" />
              {{ recording ? t('camera.stopRecording') : t('camera.record') }}
            </span>
          </NButton>

          <div class="flex gap-2">
            <NButton size="small" @click="retry" :loading="status === 'connecting'">{{ t('camera.retry') }}</NButton>
            <NButton size="small" type="primary" @click="emit('close')">{{ t('common.close') }}</NButton>
          </div>
        </div>
      </div>
    </div>
  </NModal>
</template>
