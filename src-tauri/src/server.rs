use axum::{
    body::Body,
    extract::Query,
    http::{header, StatusCode},
    response::{IntoResponse, Response},
    routing::any,
    Router,
};
use include_dir::{include_dir, Dir};
use std::collections::HashMap;

// 编译期嵌入前端构建产物 dist/
static FRONTEND: Dir = include_dir!("$CARGO_MANIFEST_DIR/../dist");

pub async fn start_server(port: u16) {
    let app = Router::new()
        .route("/__proxy", any(proxy_handler))
        .fallback(static_handler);

    let listener = tokio::net::TcpListener::bind(format!("0.0.0.0:{}", port))
        .await
        .expect("无法绑定端口");

    println!("🌐 浏览器访问: http://<本机IP>:{}", port);
    axum::serve(listener, app).await.unwrap();
}

async fn static_handler(req: axum::extract::Request) -> Response {
    let path = req.uri().path().trim_start_matches('/');
    let path = if path.is_empty() { "index.html" } else { path };

    if let Some(file) = FRONTEND.get_file(path) {
        let mime = mime_guess::from_path(path).first_or_octet_stream();
        return ([(header::CONTENT_TYPE, mime.as_ref())], file.contents()).into_response();
    }

    // SPA 路由回退
    if let Some(index) = FRONTEND.get_file("index.html") {
        return ([(header::CONTENT_TYPE, "text/html")], index.contents()).into_response();
    }

    StatusCode::NOT_FOUND.into_response()
}

async fn proxy_handler(
    Query(params): Query<HashMap<String, String>>,
    req: axum::extract::Request,
) -> Response {
    let target = match params.get("url") {
        Some(u) => u.clone(),
        None => return (StatusCode::BAD_REQUEST, "missing url").into_response(),
    };

    let method = req.method().clone();
    let headers = req.headers().clone();
    let body = axum::body::to_bytes(req.into_body(), usize::MAX)
        .await
        .unwrap_or_default();

    // ✅ 禁止 reqwest 自动跟随，否则前端拿不到 302
    let client = reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .unwrap_or_else(|_| reqwest::Client::new());

    let mut fwd = client.request(method, &target).body(body);

    for (k, v) in headers.iter() {
        let key = k.as_str();
        if key == "x-forwarded-user-agent" {
            fwd = fwd.header("user-agent", v);
        } else if key == "x-forwarded-cookie" {
            fwd = fwd.header("cookie", v);
        } else if key != "user-agent" && key != "cookie" && key != "host" && key != "connection" {
            fwd = fwd.header(k, v);
        }
    }

    match fwd.send().await {
        Ok(resp) => {
            let status = resp.status();
            let resp_headers = resp.headers().clone();
            let bytes = resp.bytes().await.unwrap_or_default();

            let mut out = Response::new(Body::from(bytes));
            let mut set_cookies: Vec<String> = Vec::new();
            let mut redirect_location: Option<axum::http::HeaderValue> = None;

            for (k, v) in resp_headers.iter() {
                let key = k.as_str();
                if key == "set-cookie" {
                    if let Ok(s) = v.to_str() {
                        set_cookies.push(s.to_string());
                    }
                } else if key == "location" && status.is_redirection() {
                    redirect_location = Some(v.clone());
                } else if key != "connection" && key != "transfer-encoding" {
                    out.headers_mut().insert(k, v.clone());
                }
            }

            // ✅ 3xx → 200，把 Location 转成 X-Redirect-Location
            if let Some(loc) = redirect_location {
                out.headers_mut().insert(
                    axum::http::HeaderName::from_static("x-redirect-location"),
                    loc,
                );
                out.headers_mut().insert(
                    axum::http::HeaderName::from_static("x-original-status"),
                    axum::http::HeaderValue::from_str(&status.as_u16().to_string()).unwrap(),
                );
                *out.status_mut() = StatusCode::OK;
            } else {
                *out.status_mut() = status;
            }

            if !set_cookies.is_empty() {
                if let Ok(json) = serde_json::to_string(&set_cookies) {
                    if let Ok(val) = axum::http::HeaderValue::from_str(&json) {
                        out.headers_mut().insert(
                            axum::http::HeaderName::from_static("x-set-cookie"),
                            val,
                        );
                    }
                }
            }

            out
        }
        Err(e) => (StatusCode::BAD_GATEWAY, format!("proxy error: {e}")).into_response(),
    }
}