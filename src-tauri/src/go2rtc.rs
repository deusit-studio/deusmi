//! go2rtc 集成 —— 管理随应用打包的 go2rtc sidecar 进程。
//!
//! go2rtc 二进制放在 src-tauri/binaries/（sidecar，见 tauri.conf.json 的 externalBin），
//! 由本模块按需启动：前端生成 go2rtc.yaml 配置后调用 start_go2rtc，本模块负责写配置、
//! 启动进程，随后前端通过其 HTTP API（默认 127.0.0.1:1984）播放摄像头 HLS 流。

use std::net::{SocketAddr, TcpStream};
use std::path::PathBuf;
use std::process::{Child, Command};
use std::sync::Mutex;
use std::time::Duration;

use tauri::{AppHandle, Manager, State};

const GO2RTC_PORT: u16 = 1984;

/// go2rtc 子进程句柄 + 最近一次写入的配置（用于检测账号/设备变化后重启）。
pub struct Go2RtcState {
    child: Mutex<Option<Child>>,
    last_config: Mutex<Option<String>>,
}

impl Go2RtcState {
    pub fn new() -> Self {
        Self {
            child: Mutex::new(None),
            last_config: Mutex::new(None),
        }
    }

    /// 停止 go2rtc 子进程（幂等）。
    pub fn kill(&self) {
        if let Ok(mut guard) = self.child.lock() {
            if let Some(mut child) = guard.take() {
                let _ = child.kill();
                let _ = child.wait();
            }
        }
    }
}

/// 检查 127.0.0.1:1984 是否已有进程监听（可能已是我们的实例或用户自启的 go2rtc）。
fn port_open() -> bool {
    let addr = SocketAddr::from(([127, 0, 0, 1], GO2RTC_PORT));
    TcpStream::connect_timeout(&addr, Duration::from_millis(600)).is_ok()
}

/// 定位随应用打包的 go2rtc 可执行文件。
fn resolve_sidecar(app: &AppHandle) -> Result<PathBuf, String> {
    // 调试 / 自定义覆盖
    if let Ok(p) = std::env::var("GO2RTC_PATH") {
        if !p.is_empty() {
            return Ok(PathBuf::from(p));
        }
    }

    let name = if cfg!(windows) { "go2rtc.exe" } else { "go2rtc" };

    // 打包后：与主程序同目录；开发期：target/debug 下
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            let candidate = dir.join(name);
            if candidate.exists() {
                return Ok(candidate);
            }
        }
    }

    // 兜底：资源目录
    let res = app.path().resource_dir().map_err(|e| e.to_string())?;
    let candidate = res.join(name);
    if candidate.exists() {
        return Ok(candidate);
    }

    Err(format!("未找到 go2rtc 可执行文件（{name}），请确认其已随应用打包"))
}

/// 把前端生成的配置写到应用配置目录，返回 go2rtc.yaml 路径。
fn write_config(app: &AppHandle, config: &str) -> Result<PathBuf, String> {
    let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let path = dir.join("go2rtc.yaml");
    std::fs::write(&path, config).map_err(|e| e.to_string())?;
    Ok(path)
}

/// 启动（或复用）go2rtc，按配置变化决定是否重启。
#[tauri::command]
pub fn start_go2rtc(app: AppHandle, state: State<'_, Go2RtcState>, config: String) -> Result<(), String> {
    let owns_child = state.child.lock().map(|g| g.is_some()).unwrap_or(false);
    let config_same = state
        .last_config
        .lock()
        .map(|c| c.as_deref() == Some(config.as_str()))
        .unwrap_or(false);

    // 端口被占但非本应用启动 → 用户自启的 go2rtc，直接复用，不打断
    if port_open() && !owns_child {
        return Ok(());
    }
    // 本应用已按此配置启动且进程仍在 → 复用
    if owns_child && config_same && port_open() {
        return Ok(());
    }

    // 其余情况（首次启动 / 配置变化 / 进程已退出）→ 停旧、写配置、启动
    state.kill();
    let bin = resolve_sidecar(&app)?;
    let cfg_path = write_config(&app, &config)?;

    let child = Command::new(&bin)
        .arg("-config")
        .arg(&cfg_path)
        .spawn()
        .map_err(|e| format!("无法启动 go2rtc（{}）：{e}", bin.display()))?;

    *state.child.lock().map_err(|e| e.to_string())? = Some(child);
    *state.last_config.lock().map_err(|e| e.to_string())? = Some(config);
    Ok(())
}

/// 停止 go2rtc（应用退出时由 run 回调调用，也暴露给前端便于手动重启）。
#[tauri::command]
pub fn stop_go2rtc(state: State<'_, Go2RtcState>) -> Result<(), String> {
    state.kill();
    Ok(())
}
