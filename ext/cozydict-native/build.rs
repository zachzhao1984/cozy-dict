fn main() {
    // NSH 0.9 describes the app from a generated manifest, but points
    // its build script at this source file. Resolve native sources beside it.
    let script = std::path::Path::new(file!());
    let root = if script.is_absolute() {
        script.parent().expect("build script directory").to_path_buf()
    } else {
        std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
    };
    let kanti = root.join("vendor/kanti/engine");
    println!("cargo:rerun-if-changed={}", kanti.display());
    let mut build = cc::Build::new();
    build.file(kanti.join("kt.c"))
        .file(kanti.join("g2p.c"))
        .include(&kanti)
        .define("KT_WEIGHTS", Some("\"kt_weights.h\""))
        .opt_level(3);
    if build.get_compiler().is_like_msvc() {
        build.flag_if_supported("/std:c11").flag_if_supported("/fp:strict");
    } else {
        build.flag_if_supported("-std=c99").flag_if_supported("-ffp-contract=off");
    }
    build.compile("cozydict_kanti");

    let speech = root.join("src/speech_macos.m");
    let selection = root.join("src/selection_click_macos.m");
    println!("cargo:rerun-if-changed={}", speech.display());
    println!("cargo:rerun-if-changed={}", selection.display());
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("macos") {
        cc::Build::new()
            .file(speech)
            .file(selection)
            .flag("-fobjc-arc")
            .flag("-fblocks")
            .compile("cozydict_speech");
        println!("cargo:rustc-link-lib=framework=Foundation");
        println!("cargo:rustc-link-lib=framework=AVFoundation");
        println!("cargo:rustc-link-lib=framework=AppKit");
    }
}
