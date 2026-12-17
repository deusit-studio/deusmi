/**
 * go2rtc 客户端 —— 把小米摄像头私有协议（MISS/legacy）桥接成浏览器可播的流。
 *
 * go2rtc 是一个独立进程（默认 API 端口 1984），本项目通过它的 HTTP API 播放实时画面：
 *   GET /api/streams              → 列出流（JSON，数组或对象）
 *   GET /api/stream.m3u8?src=...  → HLS 播放列表（前端用 hls.js 播放）
 *   GET /api/frame.jpeg?src=...   → JPEG 快照
 *
 * 摄像头对应的 go2rtc 流名约定为 `cam<did>`（见 streamNameFor），配置由 buildConfig 生成。
 */

import { invoke } from '@tauri-apps/api/core';
import { isTauri } from '@/utils/env';
import type { AuthSession, Device } from '../../types';

export const DEFAULT_GO2RTC_BASE = 'http://localhost:1984';

/** 归一化 base url（去掉尾部斜杠） */
export function normalizeBase(base: string): string {
  return base.replace(/\/+$/, '');
}

/** 摄像头 → go2rtc 流名（稳定、仅字母数字，did 为纯数字字符串） */
export function streamNameFor(camera: Device): string {
  return `cam${camera.id}`;
}

/**
 * 摄像头 → 可供 WebView2 播放的 H264 转码流名。
 *
 * 小米摄像头（MISS/cs2）多为 H265（HEVC），而 Windows WebView2/Chromium 无法解码 H265，
 * 直接播原始流会黑屏。go2rtc 内置 ffmpeg，可用 `ffmpeg:<原始流名>#video=h264` 软转码成 H264。
 */
export function h264StreamName(camera: Device): string {
  return `${streamNameFor(camera)}_h264`;
}

/** HLS 播放地址（hls.js 直接 loadSource） */
export function hlsUrl(base: string, stream: string): string {
  // mp4：走 go2rtc 的 fMP4（init.mp4 + segment.m4s），而非 TS。
  // Chromium/hls.js 对 fMP4 支持更稳；TS 走 go2rtc 手写的 mpegts muxer（首段缺 PAT/PMT 等隐患）。
  return `${normalizeBase(base)}/api/stream.m3u8?src=${encodeURIComponent(stream)}&mp4`;
}

/** 快照地址（可用作 `<img>` 封面/回退） */
export function snapshotUrl(base: string, stream: string): string {
  return `${normalizeBase(base)}/api/frame.jpeg?src=${encodeURIComponent(stream)}`;
}

/**
 * 摄像头云台旋转（上/下/左/右）。
 *
 * 小米摄像头的云台不是云端 HTTP 指令，而是 MISS 命令 cmdMotorReq(0x112) +
 * `{"operation":1..4}`，必须经 go2rtc 与摄像头之间的活动 P2P 连接下发
 * （本项目的 go2rtc 已打补丁，暴露 /api/xiaomi/motor 端点）。
 * operation 1=左 2=右 3=上 4=下；仅流正在播放时有效，否则返回 409。
 */
export async function rotateCamera(base: string, stream: string, direction: 1 | 2 | 3 | 4): Promise<void> {
  const url = `${normalizeBase(base)}/api/xiaomi/motor?src=${encodeURIComponent(stream)}&operation=${direction}`;
  // 摄像头不 ACK 时 go2rtc 会阻塞等待（UDP 最多约 5s），这里留足超时余量
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const resp = await fetch(url, { method: 'POST', signal: ctrl.signal });
    if (!resp.ok) {
      const text = await resp.text().catch(() => '');
      throw new Error(`go2rtc motor HTTP ${resp.status}${text ? `: ${text}` : ''}`);
    }
  } finally {
    clearTimeout(timer);
  }
}

/** 列出 go2rtc 已知的流名。go2rtc 未运行时抛错。 */
export async function listStreams(base: string): Promise<string[]> {
  const resp = await fetch(`${normalizeBase(base)}/api/streams`);
  if (!resp.ok) throw new Error(`go2rtc HTTP ${resp.status}`);
  const data: unknown = await resp.json();
  // 兼容两个版本：旧版返回数组，新版返回 { streamName: { producers/consumers } }
  if (Array.isArray(data)) return data.map((s) => String(s));
  return Object.keys(data as Record<string, unknown>);
}

/** 检测 go2rtc 是否可访问 */
export async function isReachable(base: string): Promise<boolean> {
  try {
    await listStreams(base);
    return true;
  } catch {
    return false;
  }
}

/**
 * 轮询等待指定流在 go2rtc 中注册完成。
 *
 * go2rtc 因配置变化重启时，存在一个「端口已就绪但 streams 尚未加载完」的窗口，
 * 此时立刻请求 /api/stream.m3u8 会得到 404 stream not found。这里轮询 /api/streams
 * 直到目标流出现，避免 hls.js 拿到瞬态 404。
 */
export async function waitForStream(base: string, stream: string, timeoutMs = 12000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      if ((await listStreams(base)).includes(stream)) return true;
    } catch {
      /* go2rtc 尚未就绪，继续等 */
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  return false;
}

/**
 * 轮询等待 HLS 流真正「可播」：直接请求 m3u8 直到返回 200 且带 #EXTM3U。
 *
 * waitForStream 只看 /api/streams，而它只反映流是否「注册」——注册之后 ffmpeg → RTSP →
 * 摄像头 cs2 P2P 握手这条转码链仍在冷启动（10~20 秒），此刻请求 m3u8 仍会瞬时 404。
 * 这里直接轮询 m3u8 本身，顺带把转码链提前热起来，保证 hls.js 拿到的是稳定可播的列表。
 */
export async function waitForHlsReady(base: string, stream: string, timeoutMs = 30000, signal?: AbortSignal): Promise<boolean> {
  const url = hlsUrl(base, stream);
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (signal?.aborted) return false;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 6000);
      const resp = await fetch(url, { signal: ctrl.signal });
      clearTimeout(timer);
      if (resp.ok) {
        const text = await resp.text();
        if (text.includes('#EXTM3U')) return true;
      }
    } catch {
      /* 未就绪（连接拒绝 / 404 / 超时），继续等 */
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}

/**
 * 依据当前登录会话与摄像头列表生成 go2rtc 配置（go2rtc.yaml）。
 *
 * go2rtc 的 xiaomi 源需要：小米账号 userId + passToken（V1:…），以及每个摄像头的
 * did + model + 局域网 IP。did/model 来自设备列表，IP 取 device_list 的 localip
 * （best-effort，缺失时占位 `<camera-lan-ip>`，需用户补全）。
 */
export function buildConfig(session: AuthSession | null, cameras: Device[]): string {
  const cred = session?.credential ?? {};
  const userId = cred.userId ?? session?.userId ?? '<xiaomi-user-id>';
  const passToken = cred.passToken ?? '';
  const region = cred.region ?? 'cn';

  const lines: string[] = [
    'api:',
    '  listen: ":1984"',
    // 关键：开启 CORS。Tauri WebView 源是 http://localhost:1420，跨域 fetch 1984 会被浏览器拦截，
    // 而 go2rtc 只有显式配置 api.origin 才会返回 Access-Control-Allow-Origin 头，否则表现为「无法连接 go2rtc」。
    '  origin: "*"',
    'log:',
    '  level: info',
  ];

  if (userId !== '<xiaomi-user-id>' && passToken) {
    lines.push('xiaomi:');
    lines.push(`  "${userId}": "${passToken}"`);
  }

  lines.push('streams:');
  for (const cam of cameras) {
    const host = cam.localIp || '<camera-lan-ip>';
    // audio=0：只转码视频（#video=h264），不需要摄像头发音频，减轻 cs2 通道负载。
    //
    // 注：此处不指定 subtype——1.9.14 的「pop buffer is full」是 cs2 缓冲写死 100 包 + 溢出当致命错误的
    // 回归 bug，跟码率/分辨率无关（实测 subtype=sd 每 ~112s 仍照爆）。根治靠打补丁重编译的 go2rtc（溢出丢最旧包）。
    const src = `xiaomi://${userId}:${region}@${host}?did=${cam.id}&model=${cam.model}&audio=0`;
    const name = streamNameFor(cam);
    lines.push(`  ${name}: "${src}"`);
    // 原始流为 H265（WebView2 解不了 → 黑屏），额外生成一条 H264 转码流供 HLS 播放。
    // 仅转码视频（#video=h264），音频已在上方用 audio=0 关掉；原始流保留作快照回退。
    //
    // #hardware=cuda：走 NVIDIA NVENC 硬编 + NVDEC 硬解（本机为 GTX 1060）。
    // 它解决的是「H265→H264 软转码太慢 → 开很久才出一帧、然后一直卡」的问题，已生效（输出 avc1）。
    // 但「pop buffer is full」发生在更上游：摄像头 cs2 通道 → go2rtc 的 100 包缓冲，与转码速度无关，
    // 所以 cuda 挡不住它。上游溢出的缓解靠上面的 subtype=sd 降码流。
    lines.push(`  ${h264StreamName(cam)}: "ffmpeg:${name}#video=h264#hardware=cuda"`);
  }

  return `${lines.join('\n')}\n`;
}

/** 是否本地 go2rtc 地址（localhost/127.0.0.1）—— 只有本地才由本应用负责启动 sidecar */
export function isLocalBase(base: string): boolean {
  try {
    const host = new URL(base).hostname.replace(/^\[|\]$/g, '');
    return host === 'localhost' || host === '127.0.0.1' || host === '::1';
  } catch {
    return false;
  }
}

/** 直接调用 Rust 启动 sidecar（不轮询）。 */
async function startGo2Rtc(config: string): Promise<void> {
  await invoke('start_go2rtc', { config });
}

/** 应用启动时预热内嵌 go2rtc（仅本地地址；空配置，真实配置在打开摄像头时写入）。 */
export function launchGo2Rtc(base: string): void {
  if (!isTauri || !isLocalBase(base)) return;
  startGo2Rtc(buildConfig(null, [])).catch((e) => console.warn('[deusmi] launch go2rtc failed:', e));
}

/**
 * 确保 go2rtc 就绪：
 *   - 本地地址 → 通过 Tauri 启动打包的 sidecar（写入配置）；
 *   - 远程地址 → 仅轮询（由用户自行部署）。
 * 启动后轮询 HTTP API 直到可访问（最多 10 秒）。
 */
export async function ensureGo2Rtc(base: string, config: string, signal?: AbortSignal): Promise<void> {
  if (isTauri && isLocalBase(base)) {
    await startGo2Rtc(config);
  }

  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    if (signal?.aborted) throw new Error('aborted');
    if (await isReachable(base)) return;
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error('go2rtc 未在 10 秒内就绪');
}
