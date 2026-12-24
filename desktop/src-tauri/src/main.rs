// Radicle for Mac (ADR 0048). Shows a loading page, starts the bundled server
// (Postgres, API and worker), opens it once it prints `READY <url>`, and stops it on quit.
// Closing the window only hides it, so reopening from the Dock is instant (ADR 0051, R4).
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::fs::{self, File};
use std::io::{BufRead, BufReader};
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::thread;
use std::time::Duration;

use tauri::webview::{DownloadEvent, NewWindowResponse};
use tauri::{
    AppHandle, Manager, RunEvent, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent,
};

struct Server(Mutex<Option<Child>>);

fn server_binary(app: &AppHandle) -> PathBuf {
    // Development: point RADICLE_SERVER at desktop/build/server/radicle-server.
    if let Ok(path) = std::env::var("RADICLE_SERVER") {
        return PathBuf::from(path);
    }
    let resources = app
        .path()
        .resource_dir()
        .expect("the app has a Resources folder");
    resources.join("server").join("radicle-server")
}

fn log_file(app: &AppHandle) -> Option<File> {
    let dir = app.path().app_log_dir().ok()?;
    fs::create_dir_all(&dir).ok()?;
    File::create(dir.join("server.log")).ok()
}

fn show_error(window: &WebviewWindow, message: &str) {
    let text = message.replace('\\', "\\\\").replace('\'', "\\'");
    let _ = window.eval(format!("window.showError && window.showError('{text}')"));
}

fn start_server(app: &AppHandle, window: WebviewWindow) -> std::io::Result<()> {
    let stderr = log_file(app).map(Stdio::from).unwrap_or_else(Stdio::null);
    let mut child = Command::new(server_binary(app))
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(stderr)
        .spawn()?;
    let stdout = child.stdout.take().expect("stdout is piped");
    app.manage(Server(Mutex::new(Some(child))));
    thread::spawn(move || {
        let mut ready = false;
        // Keep reading after READY so the server never blocks on a full pipe.
        for line in BufReader::new(stdout).lines().map_while(Result::ok) {
            if let Some(url) = line.strip_prefix("READY ") {
                match Url::parse(url.trim()) {
                    Ok(url) => {
                        ready = true;
                        let _ = window.navigate(url);
                    }
                    Err(err) => show_error(&window, &err.to_string()),
                }
            }
        }
        if !ready {
            show_error(&window, "The server stopped while starting.");
        }
    });
    Ok(())
}

fn stop_server(app: &AppHandle) {
    let Some(state) = app.try_state::<Server>() else {
        return;
    };
    let Some(mut child) = state.0.lock().expect("server lock").take() else {
        return;
    };
    // SIGTERM lets the server stop the worker and shut Postgres down cleanly.
    unsafe {
        libc::kill(child.id() as libc::pid_t, libc::SIGTERM);
    }
    for _ in 0..150 {
        if let Ok(Some(_)) = child.try_wait() {
            return;
        }
        thread::sleep(Duration::from_millis(100));
    }
    let _ = child.kill();
}

fn hide_windows(app: &AppHandle) {
    for window in app.webview_windows().values() {
        let _ = window.hide();
    }
}

fn main() {
    tauri::Builder::default()
        // The red button hides the window; Radicle keeps running in the Dock until ⌘Q.
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .setup(|app| {
            let window =
                WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                    .title("Radicle")
                    .inner_size(1280.0, 820.0)
                    .min_inner_size(900.0, 600.0)
                    // Files dropped on the window reach the web app (a .radicle file, ticket
                    // attachments) instead of Tauri's own drop events.
                    .disable_drag_drop_handler()
                    // Links that ask for a new window (target=_blank) open in the default browser.
                    .on_new_window(|url, _| {
                        let _ = Command::new("/usr/bin/open").arg(url.as_str()).spawn();
                        NewWindowResponse::Deny
                    })
                    // Attachments and exports land in Downloads and show up in Finder.
                    .on_download(|_, event| {
                        if let DownloadEvent::Finished {
                            path: Some(path),
                            success: true,
                            ..
                        } = event
                        {
                            let _ = Command::new("/usr/bin/open").arg("-R").arg(path).spawn();
                        }
                        true
                    })
                    .build()?;
            if let Err(err) = start_server(app.handle(), window.clone()) {
                show_error(&window, &err.to_string());
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("Radicle could not start")
        .run(|app, event| match event {
            // Clicking the Dock icon brings the hidden window back.
            RunEvent::Reopen {
                has_visible_windows: false,
                ..
            } => {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.show();
                    let _ = window.set_focus();
                }
            }
            // ⌘Q: the window goes away at once, then the server, the worker and Postgres stop.
            RunEvent::ExitRequested { .. } => hide_windows(app),
            RunEvent::Exit => {
                hide_windows(app);
                stop_server(app);
            }
            _ => {}
        });
}
