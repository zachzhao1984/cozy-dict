//! Read a selection through Windows UI Automation without using the clipboard.
use std::sync::{Arc, Mutex, OnceLock, atomic::{AtomicBool, Ordering}};
use std::thread::{self, JoinHandle};
use std::time::Duration;
use windows::Win32::{
    Foundation::POINT,
    Graphics::Gdi::{EnumDisplayDevicesW, GetMonitorInfoW, MonitorFromPoint, DISPLAY_DEVICEW, MONITORINFO, MONITORINFOEXW, MONITOR_DEFAULTTONEAREST},
    System::Com::{CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED},
    UI::{
        Accessibility::{CUIAutomation, IUIAutomation, IUIAutomationTextPattern, UIA_TextPatternId},
        HiDpi::{GetDpiForMonitor, MDT_EFFECTIVE_DPI},
        Input::KeyboardAndMouse::{GetAsyncKeyState, VK_LBUTTON, VK_RBUTTON, VK_MBUTTON, VK_MENU, VK_CONTROL},
        WindowsAndMessaging::GetCursorPos,
    },
};

struct Watch {
    running: Arc<AtomicBool>,
    outside: Arc<AtomicBool>,
    bounds: Arc<Mutex<[f64; 4]>>,
    thread: JoinHandle<()>,
}
static WATCH: OnceLock<Mutex<Option<Watch>>> = OnceLock::new();

fn mouse_down() -> bool {
    [VK_LBUTTON, VK_RBUTTON, VK_MBUTTON].into_iter()
        .any(|key| unsafe { GetAsyncKeyState(i32::from(key.0)) } < 0)
}

pub fn watch(x: f64, y: f64, width: f64, height: f64) -> Result<(), String> {
    let mut slot = WATCH.get_or_init(|| Mutex::new(None)).lock().map_err(|_| "Pointer monitor unavailable")?;
    if let Some(watch) = slot.as_ref() {
        *watch.bounds.lock().map_err(|_| "Pointer monitor unavailable")? = [x, y, width, height];
        watch.outside.store(false, Ordering::Relaxed);
        return Ok(());
    }
    let running = Arc::new(AtomicBool::new(true));
    let outside = Arc::new(AtomicBool::new(false));
    let bounds = Arc::new(Mutex::new([x, y, width, height]));
    let (run, hit, rect) = (running.clone(), outside.clone(), bounds.clone());
    let thread = thread::Builder::new().name("cozy-selection-pointer".into()).spawn(move || {
        let mut down = mouse_down();
        while run.load(Ordering::Relaxed) {
            thread::sleep(Duration::from_millis(10));
            let pressed = mouse_down();
            if pressed && !down {
                let mut point = POINT::default();
                if unsafe { GetCursorPos(&mut point) }.is_ok() {
                    if let Ok(bounds) = rect.lock() {
                        let [x, y, width, height] = *bounds;
                        let (px, py) = (f64::from(point.x), f64::from(point.y));
                        if px < x || px >= x + width || py < y || py >= y + height {
                            hit.store(true, Ordering::Relaxed);
                        }
                    }
                }
            }
            down = pressed;
        }
    }).map_err(|error| error.to_string())?;
    *slot = Some(Watch { running, outside, bounds, thread });
    Ok(())
}

pub fn take_outside_press() -> bool {
    WATCH.get().and_then(|slot| slot.lock().ok())
        .and_then(|slot| slot.as_ref().map(|watch| watch.outside.swap(false, Ordering::Relaxed)))
        .unwrap_or(false)
}

pub fn stop_watch() {
    let watch = WATCH.get().and_then(|slot| slot.lock().ok()).and_then(|mut slot| slot.take());
    if let Some(watch) = watch {
        watch.running.store(false, Ordering::Relaxed);
        let _ = watch.thread.join();
    }
}

struct Apartment;
impl Drop for Apartment {
    fn drop(&mut self) { unsafe { CoUninitialize() } }
}

fn modifier_held(modifier: &str) -> bool {
    let key = match modifier { "alt" => VK_MENU, "control" => VK_CONTROL, _ => return false };
    (unsafe { GetAsyncKeyState(i32::from(key.0)) }) < 0
}

pub fn read(modifier: &str) -> Option<String> {
    // Wait for the selection gesture to finish before showing a panel.
    if !modifier_held(modifier) || unsafe { GetAsyncKeyState(i32::from(VK_LBUTTON.0)) } < 0 { return None; }
    unsafe { CoInitializeEx(None, COINIT_MULTITHREADED).ok().ok()? };
    let _apartment = Apartment;
    // Every UI Automation object is released before this thread leaves COM.
    unsafe {
        let automation: IUIAutomation = CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER).ok()?;
        let element = automation.GetFocusedElement().ok()?;
        if element.CurrentIsPassword().ok()?.as_bool() { return None; }
        let pid = element.CurrentProcessId().ok()?;
        if pid <= 0 || pid as u32 == std::process::id() { return None; }
        let pattern: IUIAutomationTextPattern = element.GetCurrentPatternAs(UIA_TextPatternId).ok()?;
        let ranges = pattern.GetSelection().ok()?;
        if ranges.Length().ok()? != 1 { return None; }
        let text = ranges.GetElement(0).ok()?.GetText(129).ok()?.to_string();
        let text = text.trim();
        if !modifier_held(modifier) || text.chars().count() > 128 || !super::eligible_text(text) { return None; }
        let mut point = POINT::default();
        GetCursorPos(&mut point).ok()?;
        let monitor = MonitorFromPoint(point, MONITOR_DEFAULTTONEAREST);
        let mut info = MONITORINFOEXW::default();
        info.monitorInfo.cbSize = std::mem::size_of::<MONITORINFOEXW>() as u32;
        if !GetMonitorInfoW(monitor, &mut info as *mut _ as *mut MONITORINFO).as_bool() { return None; }
        let mut dx = 96;
        let mut dy = 96;
        let _ = GetDpiForMonitor(monitor, MDT_EFFECTIVE_DPI, &mut dx, &mut dy);
        let scale = f64::from(dx.max(1)) / 96.0;
        let mut named = DISPLAY_DEVICEW { cb: std::mem::size_of::<DISPLAY_DEVICEW>() as u32, ..Default::default() };
        let device = windows::core::PCWSTR(info.szDevice.as_ptr());
        let name = if EnumDisplayDevicesW(device, 0, &mut named, 0).as_bool() {
            String::from_utf16_lossy(&named.DeviceString[..named.DeviceString.iter().position(|&c| c == 0).unwrap_or(named.DeviceString.len())])
        } else { String::new() };
        let rect = info.monitorInfo.rcMonitor;
        Some(serde_json::json!({ "text": text, "pid": pid,
            "x": f64::from(point.x - rect.left) / scale,
            "y": f64::from(point.y - rect.top) / scale,
            "width": 0, "height": 0,
            "monitor": { "name": name, "scale": scale, "nativeX": rect.left, "nativeY": rect.top,
                "width": f64::from(rect.right - rect.left) / scale,
                "height": f64::from(rect.bottom - rect.top) / scale,
                "primary": info.monitorInfo.dwFlags & 1 != 0 } }).to_string())
    }
}
