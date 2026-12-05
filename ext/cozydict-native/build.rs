fn main() {
    println!("cargo:rerun-if-changed=src/speech_macos.m");
    println!("cargo:rerun-if-changed=src/selection_click_macos.m");
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("macos") {
        cc::Build::new()
            .file("src/speech_macos.m")
            .file("src/selection_click_macos.m")
            .flag("-fobjc-arc")
            .flag("-fblocks")
            .compile("cozydict_speech");
        println!("cargo:rustc-link-lib=framework=Foundation");
        println!("cargo:rustc-link-lib=framework=AVFoundation");
        println!("cargo:rustc-link-lib=framework=AppKit");
    }
}
