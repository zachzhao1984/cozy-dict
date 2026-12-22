//! Accessibility selection readers. No events, clipboard, or text are recorded.
#[cfg(target_os = "windows")]
#[path = "selection_windows.rs"]
pub(crate) mod windows;
#[cfg(target_os = "linux")]
#[path = "selection_linux.rs"]
pub(crate) mod linux;

fn eligible_text(text: &str) -> bool {
    !text.is_empty()
        && text.chars().any(|c| c.is_ascii_alphabetic())
        && text.chars().all(|c| c.is_ascii_alphabetic() || c.is_ascii_whitespace() || "-'’".contains(c))
}

#[cfg(test)]
mod tests {
    #[test]
    fn accepts_english_words_and_phrases_only() {
        assert!(super::eligible_text("look after"));
        assert!(super::eligible_text("don't"));
        assert!(!super::eligible_text(" "));
        assert!(!super::eligible_text("p@ssw0rd"));
        assert!(!super::eligible_text("中文"));
    }
}

#[cfg(target_os = "macos")]
mod macos {
    use std::ffi::{CString, c_char, c_void};
    use std::ptr;

    type CFRef = *const c_void;
    const UTF8: u32 = 0x0800_0100;

    #[link(name = "ApplicationServices", kind = "framework")]
    unsafe extern "C" {
        fn AXIsProcessTrusted() -> bool;
        fn AXIsProcessTrustedWithOptions(options: CFRef) -> bool;
        static kAXTrustedCheckOptionPrompt: CFRef;
        fn AXUIElementCreateSystemWide() -> CFRef;
        fn AXUIElementCopyAttributeValue(
            element: CFRef,
            attribute: CFRef,
            value: *mut CFRef,
        ) -> i32;
        fn AXUIElementCopyParameterizedAttributeValue(
            element: CFRef,
            attribute: CFRef,
            parameter: CFRef,
            value: *mut CFRef,
        ) -> i32;
        fn AXValueGetTypeID() -> usize;
        fn AXValueGetValue(value: CFRef, value_type: i32, output: *mut c_void) -> bool;
        fn AXUIElementGetPid(element: CFRef, pid: *mut i32) -> i32;
        fn AXUIElementSetMessagingTimeout(element: CFRef, timeout: f32) -> i32;
    }
    #[link(name = "CoreFoundation", kind = "framework")]
    unsafe extern "C" {
        static kCFBooleanTrue: CFRef;
        fn CFRelease(value: CFRef);
        fn CFGetTypeID(value: CFRef) -> usize;
        fn CFStringGetTypeID() -> usize;
        fn CFStringCreateWithCString(alloc: CFRef, value: *const c_char, encoding: u32) -> CFRef;
        fn CFStringGetLength(value: CFRef) -> isize;
        fn CFStringGetCString(
            value: CFRef,
            buffer: *mut c_char,
            size: isize,
            encoding: u32,
        ) -> bool;
        fn CFDictionaryCreate(
            alloc: CFRef,
            keys: *const CFRef,
            values: *const CFRef,
            count: isize,
            key_callbacks: CFRef,
            value_callbacks: CFRef,
        ) -> CFRef;
    }
    #[repr(C)]
    #[derive(Clone, Copy)]
    struct Point {
        x: f64,
        y: f64,
    }
    #[repr(C)]
    struct Size {
        width: f64,
        height: f64,
    }
    #[repr(C)]
    struct Rect {
        origin: Point,
        size: Size,
    }
    #[link(name = "CoreGraphics", kind = "framework")]
    unsafe extern "C" {
        fn CGEventCreate(source: CFRef) -> CFRef;
        fn CGEventGetLocation(event: CFRef) -> Point;
        fn CGEventSourceFlagsState(state: i32) -> u64;
        fn CGEventSourceButtonState(state: i32, button: u32) -> bool;
    }

    struct Owned(CFRef);
    impl Drop for Owned {
        fn drop(&mut self) {
            if !self.0.is_null() {
                unsafe { CFRelease(self.0) }
            }
        }
    }
    fn attribute(element: CFRef, name: &str) -> Option<Owned> {
        let name = CString::new(name).ok()?;
        let key = Owned(unsafe { CFStringCreateWithCString(ptr::null(), name.as_ptr(), UTF8) });
        if key.0.is_null() {
            return None;
        }
        let mut value = ptr::null();
        let result = unsafe { AXUIElementCopyAttributeValue(element, key.0, &mut value) };
        if result == 0 && !value.is_null() {
            Some(Owned(value))
        } else {
            None
        }
    }
    fn string(value: CFRef, max_chars: isize) -> Option<String> {
        if unsafe {
            CFGetTypeID(value) != CFStringGetTypeID() || CFStringGetLength(value) > max_chars
        } {
            return None;
        }
        let mut buffer = vec![0u8; max_chars as usize * 4 + 1];
        if !unsafe {
            CFStringGetCString(
                value,
                buffer.as_mut_ptr().cast(),
                buffer.len() as isize,
                UTF8,
            )
        } {
            return None;
        }
        let end = buffer.iter().position(|&x| x == 0)?;
        String::from_utf8(buffer[..end].to_vec()).ok()
    }
    fn selected_bounds(element: CFRef) -> Option<Rect> {
        let range = attribute(element, "AXSelectedTextRange")?;
        if unsafe { CFGetTypeID(range.0) } != unsafe { AXValueGetTypeID() } {
            return None;
        }
        let name = CString::new("AXBoundsForRange").ok()?;
        let key = Owned(unsafe { CFStringCreateWithCString(ptr::null(), name.as_ptr(), UTF8) });
        if key.0.is_null() { return None; }
        let mut value = ptr::null();
        if unsafe { AXUIElementCopyParameterizedAttributeValue(element, key.0, range.0, &mut value) } != 0 || value.is_null() {
            return None;
        }
        let value = Owned(value);
        if unsafe { CFGetTypeID(value.0) } != unsafe { AXValueGetTypeID() } { return None; }
        let mut rect = Rect { origin: Point { x: 0.0, y: 0.0 }, size: Size { width: 0.0, height: 0.0 } };
        // kAXValueCGRectType: the bounds are in top-left global screen coordinates.
        if !unsafe { AXValueGetValue(value.0, 3, (&mut rect as *mut Rect).cast()) }
            || !rect.origin.x.is_finite() || !rect.origin.y.is_finite()
            || !rect.size.width.is_finite() || !rect.size.height.is_finite()
            || rect.size.width <= 0.0 || rect.size.height <= 0.0 {
            return None;
        }
        Some(rect)
    }

    pub fn trusted() -> bool {
        unsafe { AXIsProcessTrusted() }
    }
    pub fn request() -> bool {
        unsafe {
            let key = kAXTrustedCheckOptionPrompt;
            let value = kCFBooleanTrue;
            let options = Owned(CFDictionaryCreate(
                ptr::null(),
                &key,
                &value,
                1,
                ptr::null(),
                ptr::null(),
            ));
            !options.0.is_null() && AXIsProcessTrustedWithOptions(options.0)
        }
    }
    fn modifier_held(modifier: &str) -> bool {
        let mask = match modifier { "alt" => 1 << 19, "control" => 1 << 18, _ => return false };
        unsafe { CGEventSourceFlagsState(0) & mask != 0 }
    }

    pub fn read(modifier: &str) -> Option<String> {
        if !modifier_held(modifier) || unsafe { CGEventSourceButtonState(0, 0) } || !trusted() {
            return None;
        }
        let system = Owned(unsafe { AXUIElementCreateSystemWide() });
        if system.0.is_null() {
            return None;
        }
        let app = attribute(system.0, "AXFocusedApplication")?;
        unsafe {
            AXUIElementSetMessagingTimeout(app.0, 0.5);
        }
        let mut pid = 0;
        if unsafe { AXUIElementGetPid(app.0, &mut pid) } != 0 || pid == std::process::id() as i32 {
            return None;
        }
        let element = attribute(app.0, "AXFocusedUIElement")?;
        unsafe {
            AXUIElementSetMessagingTimeout(element.0, 0.5);
        }
        let role = attribute(element.0, "AXRole").and_then(|r| string(r.0, 128))?;
        let subrole = attribute(element.0, "AXSubrole").and_then(|r| string(r.0, 128));
        if role == "AXSecureTextField" || subrole.as_deref() == Some("AXSecureTextField") {
            return None;
        }
        let selected = attribute(element.0, "AXSelectedText")?;
        let text = string(selected.0, 128)?;
        let text = text.trim();
        if !modifier_held(modifier) || !super::eligible_text(text) {
            return None;
        }
        let event = Owned(unsafe { CGEventCreate(ptr::null()) });
        if event.0.is_null() {
            return None;
        }
        let point = unsafe { CGEventGetLocation(event.0) };
        let bounds = selected_bounds(element.0).unwrap_or(Rect {
            origin: point,
            size: Size { width: 0.0, height: 0.0 },
        });
        Some(
            serde_json::json!({ "text": text, "pid": pid, "x": bounds.origin.x, "y": bounds.origin.y,
                "width": bounds.size.width, "height": bounds.size.height }).to_string(),
        )
    }
}

pub fn trusted() -> bool {
    #[cfg(target_os = "macos")]
    { macos::trusted() }
    #[cfg(target_os = "windows")]
    { true }
    #[cfg(target_os = "linux")]
    { linux::trusted() }
    #[cfg(not(any(target_os = "macos", target_os = "windows", target_os = "linux")))]
    { false }
}
pub fn request() -> bool {
    #[cfg(target_os = "macos")]
    { macos::request() }
    #[cfg(target_os = "windows")]
    { true }
    #[cfg(target_os = "linux")]
    { linux::request() }
    #[cfg(not(any(target_os = "macos", target_os = "windows", target_os = "linux")))]
    { false }
}
pub fn read(modifier: &str) -> Option<String> {
    #[cfg(target_os = "macos")]
    { macos::read(modifier) }
    #[cfg(target_os = "windows")]
    { windows::read(modifier) }
    #[cfg(target_os = "linux")]
    { linux::read(modifier) }
    #[cfg(not(any(target_os = "macos", target_os = "windows", target_os = "linux")))]
    { let _ = modifier; None }
}

pub fn place_panel(x: f64, y: f64, width: f64, height: f64) -> Result<(), String> {
    #[cfg(target_os = "linux")]
    { linux::place_panel(x, y, width, height) }
    #[cfg(not(target_os = "linux"))]
    { let _ = (x, y, width, height); Ok(()) }
}

pub fn prime() {
    #[cfg(target_os = "linux")]
    { linux::prime() }
}
