mod go2rtc;
mod server;

use tauri::Manager;

// ---------------------------------------------------------------------------
// 本机局域网 IP
// ---------------------------------------------------------------------------

/// 返回本机出站网卡的 IPv4（用于判断摄像头是否与本机处于同一局域网）。
/// 通过 UDP 连接到公网地址（不实际发包）来确定出站网卡，拿到其 local_addr。
#[tauri::command]
fn local_ip() -> Option<String> {
    let sock = std::net::UdpSocket::bind("0.0.0.0:0").ok()?;
    sock.connect("8.8.8.8:80").ok()?;
    sock.local_addr().ok().map(|a| a.ip().to_string())
}

// ---------------------------------------------------------------------------
// Tauri 启动
// ---------------------------------------------------------------------------

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(tauri_plugin_http::init())
        .setup(|_app| {
            tauri::async_runtime::spawn(async {
                server::start_server(3456).await;
            });
            Ok(())
        })
        .manage(go2rtc::Go2RtcState::new())
        .invoke_handler(tauri::generate_handler![
            go2rtc::start_go2rtc,
            go2rtc::stop_go2rtc,
            local_ip
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application");

    app.run(|app_handle, event| match event {
        // 仅当「用户关闭窗口」触发退出（code 为 None）且主窗口已不存在时才允许真正退出。
        // 主窗口仍存在时阻止退出 —— 避免独立窗口关闭被误判为「最后一个窗口关闭」导致整个应用退出。
        // 程序化退出/重启（code 为 Some，如 updater 的 restart）不受此限制。
        tauri::RunEvent::ExitRequested { code, api, .. } => {
            if code.is_none() && app_handle.get_webview_window("main").is_some() {
                api.prevent_exit();
            }
        }
        // 退出时回收 go2rtc 子进程，避免残留占用 1984 端口
        tauri::RunEvent::Exit => {
            if let Some(state) = app_handle.try_state::<go2rtc::Go2RtcState>() {
                state.kill();
            }
        }
        _ => {}
    });
}
