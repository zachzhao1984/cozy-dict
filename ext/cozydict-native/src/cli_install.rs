use sha2::{Digest, Sha256};
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};

fn digest(bytes: &[u8]) -> String {
    format!("{:x}", Sha256::digest(bytes))
}

fn directory() -> Result<PathBuf, String> {
    #[cfg(target_os = "windows")]
    { std::env::var_os("LOCALAPPDATA").map(PathBuf::from).map(|p| p.join("Programs").join("Cozydict").join("bin")).ok_or("LOCALAPPDATA is unavailable".into()) }
    #[cfg(not(target_os = "windows"))]
    { std::env::var_os("HOME").map(PathBuf::from).map(|p| p.join(".local").join("bin")).ok_or("HOME is unavailable".into()) }
}

fn install_file(source: &Path, dir: &Path, data: &Path) -> Result<PathBuf, String> {
    let bytes = fs::read(source).map_err(|e| format!("Cannot read bundled command: {e}"))?;
    if bytes.len() < 1024 { return Err("The bundled command is missing or invalid".into()); }
    let name = if cfg!(windows) { "cozydict.exe" } else { "cozydict" };
    let target = dir.join(name);
    let marker = data.join("cli.sha256");
    fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    fs::create_dir_all(data).map_err(|e| e.to_string())?;
    match fs::symlink_metadata(&target) {
        Ok(meta) => {
            if !meta.file_type().is_file() { return Err(format!("Refusing to replace existing {}", target.display())); }
            let old = fs::read(&target).map_err(|e| e.to_string())?;
            let old_hash = digest(&old);
            let owned = fs::read_to_string(&marker).unwrap_or_default();
            if old_hash != digest(&bytes) && owned.trim() != old_hash {
                return Err(format!("Refusing to replace an existing command at {}", target.display()));
            }
        }
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => {},
        Err(e) => return Err(e.to_string()),
    }
    let temp = dir.join(format!(".{name}.{}.tmp", std::process::id()));
    let mut created = false;
    let result = (|| -> Result<(), String> {
        let mut file = OpenOptions::new().write(true).create_new(true).open(&temp).map_err(|e| e.to_string())?;
        created = true;
        file.write_all(&bytes).map_err(|e| e.to_string())?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            file.set_permissions(fs::Permissions::from_mode(0o755)).map_err(|e| e.to_string())?;
        }
        drop(file);
        fs::rename(&temp, &target).map_err(|e| e.to_string())?;
        fs::write(&marker, digest(&bytes)).map_err(|e| e.to_string())?;
        Ok(())
    })();
    if result.is_err() && created { let _ = fs::remove_file(&temp); }
    result?;
    Ok(target)
}

pub fn install(source: PathBuf, data: PathBuf) -> Result<String, String> {
    let target = install_file(&source, &directory()?, &data)?;
    Ok(target.to_string_lossy().into_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn installed_command_runs_from_an_isolated_directory() {
        let root = std::env::temp_dir().join(format!("cozydict-cli-execute-{}", std::process::id()));
        fs::create_dir_all(&root).unwrap();
        let source = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../assets/cozydict-cli.bin");
        let target = install_file(&source, &root.join("bin"), &root.join("data")).unwrap();
        let output = std::process::Command::new(target).arg("software").output().unwrap();
        assert!(output.status.success());
        assert!(String::from_utf8_lossy(&output.stdout).contains("软件"));
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn does_not_remove_a_preexisting_temporary_file() {
        let root = std::env::temp_dir().join(format!("cozydict-cli-tmp-{}", std::process::id()));
        let dir = root.join("bin");
        fs::create_dir_all(&dir).unwrap();
        let source = root.join("source");
        fs::write(&source, vec![1; 2048]).unwrap();
        let name = if cfg!(windows) { "cozydict.exe" } else { "cozydict" };
        let temp = dir.join(format!(".{name}.{}.tmp", std::process::id()));
        fs::write(&temp, b"keep").unwrap();
        assert!(install_file(&source, &dir, &root.join("data")).is_err());
        assert_eq!(fs::read(&temp).unwrap(), b"keep");
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn installs_and_upgrades_only_its_own_command() {
        let root = std::env::temp_dir().join(format!("cozydict-cli-install-{}", std::process::id()));
        fs::create_dir_all(&root).unwrap();
        let source = root.join("source");
        let dir = root.join("bin");
        let data = root.join("data");
        fs::write(&source, vec![1; 2048]).unwrap();
        let target = install_file(&source, &dir, &data).unwrap();
        assert_eq!(fs::read(&target).unwrap(), vec![1; 2048]);
        fs::write(&source, vec![2; 2048]).unwrap();
        install_file(&source, &dir, &data).unwrap();
        assert_eq!(fs::read(&target).unwrap(), vec![2; 2048]);
        fs::write(&target, b"user file").unwrap();
        assert!(install_file(&source, &dir, &data).unwrap_err().contains("Refusing"));
        assert_eq!(fs::read(&target).unwrap(), b"user file");
        #[cfg(unix)]
        {
            fs::remove_file(&target).unwrap();
            std::os::unix::fs::symlink(&source, &target).unwrap();
            assert!(install_file(&source, &dir, &data).unwrap_err().contains("Refusing"));
            assert_eq!(fs::read(&source).unwrap(), vec![2; 2048]);
        }
        fs::remove_dir_all(root).unwrap();
    }
}
