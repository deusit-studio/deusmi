# DeusMi

米家（小米智能家居）桌面客户端，基于 Vue 3 + Vite + Tauri v2 + Naive UI + Pinia。

本仓库是一个 **monorepo**：应用（根目录 `src/`） + 独立的米家 SDK（`packages/miot`，npm 包名 `@deusmi/miot`）。

## 目录结构

```
deusmi/
├── src/                      # 应用（Vue + Pinia + Tauri）
│   ├── stores/               # Pinia store（适配层，桥接 UI 与 SDK）
│   ├── views/                # 页面
│   ├── components/           # 组件
│   └── ...
├── packages/
│   └── miot/                 # @deusmi/miot —— 米家 SDK（可独立发布到 npm）
│       ├── src/
│       │   ├── index.ts      # 统一入口
│       │   ├── core.ts       # MiotClient（自管理状态 + 两级子 API）
│       │   ├── constant.ts   # 常量 / 服务器解析
│       │   ├── request.ts    # HTTP 请求封装
│       │   ├── crypto.ts     # 加签 / RC4 加密
│       │   ├── types.ts      # 类型
│       │   └── client/       # auth / device / scene / notification / transport
│       ├── package.json
│       └── tsup.config.ts
├── vite.config.ts
├── tsconfig.json
└── package.json
```

## 环境要求

- Node.js >= 22.12（见 `engines`）
- pnpm / npm
- Rust（Tauri 桌面构建需要）

## 安装与运行

```bash
npm install          # 或 pnpm install

# 浏览器开发模式（Vite dev，走 /__proxy 代理）
npm run dev

# Tauri 桌面
npm run tauri:dev

# 构建
npm run build        # vue-tsc + vite build
```

## @deusmi/miot SDK

`packages/miot` 是完全自包含的（不依赖 Pinia / `@/` 别名），可以整体拷走或发布到 npm 单独使用。

### 用法

```ts
import { createMiotClient } from '@deusmi/miot';

const miot = createMiotClient({
  deviceId: 'your-device-fingerprint',
  machineCode: 'cn',      // cn/sg/us/de/ru/i2
  newDomain: true,        // CN 是否用新域名 api.mijia.tech
});

// 登录（成功后 SDK 自管理凭证）
await miot.auth.login('password', { username, password });

// 两级子 API
const homes = await miot.device.getHome();
const devices = await miot.device.getDevice();
const scenes = await miot.scene.getScenes();
const list = await miot.notification.getNotifications();

// 派生信息
miot.serverUrl;   // https://api.mijia.tech/app
miot.sid;         // mijia / xiaomiio
miot.credential;  // 当前凭证
miot.isLoggedIn;
```

### 构建 / 发布

```bash
cd packages/miot
npm run build        # tsup 产出 dist/（ESM + CJS + .d.ts）
npm publish          # 发布到 npm
```

## 注意事项

- **不要提交 secrets**：`.env`、`go2rtc.yaml` 里的 `passToken`（`V1:...`）、代码里硬编码的账号密码等，开源前务必抽成环境变量并从 git 历史清除。
- SDK 内部仍有一些待收敛的类型/逻辑（登录换 token 等），`vite build` 可过，`vue-tsc` 会有部分报错，属已知待办。
- **go2rtc 二进制不入库**：`src-tauri/.gitignore` 已忽略 `binaries/`。Tauri 打包（`npm run tauri:build`）需要 `src-tauri/binaries/go2rtc-x86_64-pc-windows-msvc.exe` 存在，首次构建请按下述步骤自行生成。

### go2rtc 二进制构建（Windows x86_64）

前面摄像头黑屏问题根因是 [go2rtc 1.9.14 的 cs2 缓冲回归](https://github.com/AlexxIT/go2rtc/issues/2057)（`miss: read media: cs2: pop buffer is full`），已打上游同款补丁（PR #2377，缓冲 100→256、溢出丢最旧包重试）。官方 Windows 版为纯 Go 编译（CGO 禁用，ffmpeg 走外部进程），无需 C 工具链：

```bash
# 1. 拉取 v1.9.14 源码并打补丁（补丁见提交，修复 pkg/xiaomi/miss/cs2/conn.go 的缓冲逻辑）
# 2. 编译（CGO_ENABLED=0 纯 Go，-ldflags "-s -w" 对齐官方产物）
cd go2rtc-src
CGO_ENABLED=0 GOOS=windows GOARCH=amd64 \
  go build -ldflags "-s -w" -trimpath \
  -o ../src-tauri/binaries/go2rtc-x86_64-pc-windows-msvc.exe
```

- 开发模式下优先用 `src-tauri/target/debug/go2rtc.exe`（见 `src-tauri/src/go2rtc.rs` 的 `resolve_sidecar`，可用环境变量 `GO2RTC_PATH` 覆盖）。
- 上游原版 1.9.14 备份为 `binaries/go2rtc-x86_64-pc-windows-msvc.exe.orig-1914.bak`（不入仓库，本机保留）。

## **免责声明**

> 1. **适用范围** 本项目为开源非营利项目，仅供学术研究或个人测试用途。严禁用于商业服务、网络攻击、数据窃取、系统破坏等违反《网络安全法》及使用者所在地司法管辖区的法律规定的场景。
> 2. **非官方声明** 本项目由第三方开发者独立开发，与小米集团及其关联方（下称"权利方"）无任何隶属/合作关系，亦未获其官方授权/认可或技术支持。项目中涉及的商标、固件、云服务的所有权利归属小米集团。若权利方主张权益，使用者应立即主动停止使用并删除本项目。
>
> 继续下载或运行本项目，即表示您已完整阅读并同意[用户协议](./packages/miot/agreement.md)，否则请立即终止使用并彻底删除本项目。

## License

见仓库根目录。
