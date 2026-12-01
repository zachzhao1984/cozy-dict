//! macOS accessibility selection reader. No events, clipboard, or text are recorded.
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
    struct Point {
        x: f64,
        y: f64,
    }
    #[link(name = "CoreGraphics", kind = "framework")]
    unsafe extern "C" {
        fn CGEventCreate(source: CFRef) -> CFRef;
        fn CGEventGetLocation(event: CFRef) -> Point;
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
    pub fn read() -> Option<String> {
        if !trusted() {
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
        if text.is_empty()
            || !text.chars().any(|c| c.is_ascii_alphabetic())
            || !text
                .chars()
                .all(|c| c.is_ascii_alphabetic() || c.is_ascii_whitespace() || "-'’".contains(c))
        {
            return None;
        }
        let event = Owned(unsafe { CGEventCreate(ptr::null()) });
        if event.0.is_null() {
            return None;
        }
        let point = unsafe { CGEventGetLocation(event.0) };
        Some(
            serde_json::json!({ "text": text, "pid": pid, "x": point.x, "y": point.y }).to_string(),
        )
    }
}

pub fn trusted() -> bool {
    #[cfg(target_os = "macos")]
    {
        macos::trusted()
    }
    #[cfg(not(target_os = "macos"))]
    {
        false
    }
}
pub fn request() -> bool {
    #[cfg(target_os = "macos")]
    {
        macos::request()
    }
    #[cfg(not(target_os = "macos"))]
    {
        false
    }
}
pub fn read() -> Option<String> {
    #[cfg(target_os = "macos")]
    {
        macos::read()
    }
    #[cfg(not(target_os = "macos"))]
    {
        None
    }
}
