<div align="center">
  <img src="assets/cozydict-brand.webp" alt="Cozydict：趴在词典上休息的猫" width="480" />

  # Cozydict

  **一本安静、趁手的离线英汉词典。**

  查词、听发音、读例句，顺手收藏值得记住的词。

  [下载 Cozydict](https://github.com/zachzhao1984/cozy-dict/releases/latest) · [功能介绍](#功能) · [从源码运行](#从源码运行) · [词典数据](#词典数据)
</div>

---

## 一查，就有答案

输入英文单词或短语，从即时候选中选择，或按回车精确查找。也可输入简体或繁体中文并提交，从匹配的释义反查英文单词和短语。词条按词性和义项组织，中英释义、双语例句、同反义词及相关短语各就其位。

**词典随应用分发，启动和查词无需联网。** 内容由 [open-learner-dict](https://github.com/greypapl/open-learner-dict) 提供；实际展示的例句、词形和关联词取决于词库收录情况。

<div align="center">
  <img src="website/assets/cozydict-screen.webp" alt="Cozydict 深色模式：展示 record 的发音、词形变化、释义和例句" width="800" />
  <p><sub>Cozydict 1.1.2 · macOS 深色模式</sub></p>
</div>

## 下载与安装

前往 [GitHub Releases](https://github.com/zachzhao1984/cozy-dict/releases/latest)，选择对应平台的文件：

| 平台 | 选择的文件 |
| --- | --- |
| macOS · Apple 芯片 | `macos-aarch64.dmg` 或 `macos-aarch64.tar.gz` |
| macOS · Intel | `macos-x86_64.dmg` 或 `macos-x86_64.tar.gz` |
| Windows · x86-64 | `windows-x86_64-setup.exe` 安装程序；也可选择 ZIP 便携包 |
| Windows · ARM64 | `windows-aarch64-setup.exe` 安装程序；也可选择 ZIP 便携包 |
| Linux · x86-64 | `linux-x86_64.tar.gz` |
| Linux · ARM64 | `linux-aarch64.tar.gz` |

macOS 包尚未经过 Apple 公证，Windows 安装程序和应用尚未签名，系统可能提示或阻止打开。Linux 单词离线发音需要预先安装 eSpeak NG 或 eSpeak；例句发音无需额外安装。

### 脚本安装

脚本从 GitHub 最新正式 Release 下载对应的安装包，并根据 Release 提供的 SHA-256 校验文件。也可以在克隆本仓库后直接运行 `scripts/` 下的脚本。

**Linux · x86-64 / ARM64**（需要 Bash、curl、jq、sha256sum 和 tar）：

```sh
curl -fsSL https://raw.githubusercontent.com/zachzhao1984/cozy-dict/main/scripts/install-linux.sh | bash
```

脚本安装到 `~/.local/opt/Cozydict`，并在应用菜单中创建启动项，无需管理员权限。需要系统提供 GTK 4；离线系统语音另需 eSpeak。若安装目录或同名启动项已存在，脚本会停止，避免覆盖现有文件。安装后的应用可自行检查更新。

**Windows · x86-64 / ARM64**（PowerShell 5.1 或更新版本）：

```powershell
irm https://raw.githubusercontent.com/zachzhao1984/cozy-dict/main/scripts/install-windows.ps1 | iex
```

Windows 脚本启动安装向导，由用户完成安装。ARM64 设备优先使用原生安装包；如果最新版本尚无该包，则使用 x86-64 包。安装程序未签名，Windows 可能显示安全提示。

### 脚本卸载

卸载前请退出 Cozydict。脚本移除应用和对应的菜单项，保留本机历史、收藏和设置。

**Linux**（适用于上述脚本安装的版本，需要 Bash 和 jq）：

```sh
curl -fsSL https://raw.githubusercontent.com/zachzhao1984/cozy-dict/main/scripts/uninstall-linux.sh | bash
```

**Windows**（适用于安装向导安装的当前用户版本）：

```powershell
irm https://raw.githubusercontent.com/zachzhao1984/cozy-dict/main/scripts/uninstall-windows.ps1 | iex
```

Windows 会打开卸载向导；使用 ZIP 便携包时，请手动删除解压出的应用文件夹。Linux 手动解压的版本也需手动删除。

## 功能

- **查得清楚** — 词性、音标、中英释义和双语例句集中呈现；词形变化、词族及关联词按词库内容显示。
- **听见区别** — 单词美音、英音优先使用 Microsoft Edge 在线语音；联网或在线播放不可用时回退到系统语音。在线单词发音会将文字发送给微软；系统语音取决于设备已安装的声音。例句使用内置的 Kanti Tiny 在本机离线合成，不区分英音和美音。
- **随时回看** — 历史和收藏保存在本机，方便重温。
- **命令行查词** — 在设置中安装 `cozydict` 后，可在终端运行 `cozydict software`、`cozydict "人工智能"`，或用 `cozydict --json software` 输出 JSON。命令离线运行，终端中自动显示颜色；管道、重定向、JSON 和设置 `NO_COLOR` 时输出纯文本。macOS / Linux 安装到 `~/.local/bin/cozydict`，Windows 安装到 `%LOCALAPPDATA%\Programs\Cozydict\bin\cozydict.exe`。若终端找不到命令，请将该目录加入用户 PATH 后重新打开终端。安装不会覆盖其他同名文件；应用更新后可再次点击安装以更新命令。
- **留在托盘** — Linux 系统托盘提供打开、设置、猫咪动画和退出菜单；需要 `gdbus` 和支持 StatusNotifier 的桌面面板，GNOME 需要 AppIndicator 扩展。
- **划词即查** — 在 macOS 或 Windows 开启划词查词后，按住 Option / Alt 或 Control 并选中英文查看释义；在 Linux Wayland（如 Hyprland）上选中英文并松开鼠标即可通过主选区查词，需要安装 `wl-clipboard`（`wl-paste`）。macOS 需要辅助功能权限；成功查到的词会保存在本机历史中。
- **按自己的习惯阅读** — 支持明色、暗色、跟随系统；在 Omarchy 上还可选择 Omarchy 主题，通过 `nsh-omarchy` 包跟随桌面配色与明暗模式。macOS 和 Linux 可在显示设置中调整主窗口背景透明度，文字和控件保持清晰；Windows 暂不支持此设置。界面语言与释义语言可分别设置。可在 macOS、Windows 和 Linux 正式安装包中开启登录时自动启动。

## 从源码运行

需要 [NSH 0.12.0](https://nsh.dev/)、Rust 和目标桌面平台的构建工具链：

```sh
mkdir -p .nsh/rust .nsh/rust-describe
for dir in .nsh/rust .nsh/rust-describe; do
  cp ci/nsh-workspace.lock "$dir/Cargo.lock"
done
bash scripts/build-cli.sh
nsh check
nsh build
nsh test
nsh run
```

构建前同步仓库锁文件，确保图标与 Omarchy 模块与 NSH 0.12.0 使用相同的 `nsh-core`。字体枚举使用 `nsh-fonts` 0.5.0 的纯 Rust 接口，由应用原生模块接入，避免其旧版 NSH 绑定引入第二套运行时。发布流程固定安装 NSH 0.12.0，并在安装版本与项目依赖不一致时停止，避免混用版本。`scripts/build-cli.sh` 构建并打包当前平台的命令行工具；修改词典或命令行代码后应重新运行。Windows 上使用 Git Bash 运行上述命令。

在对应平台打包，例如：

```sh
nsh package --target macos
nsh package --target windows
nsh package --target linux
```

本地桌面包通常在对应系统上构建。正式发布的 macOS 包在 Linux 上交叉编译并检查签名和架构；Windows 安装程序由 Inno Setup 编译，Linux 构建依赖 GTK 和 WebKitGTK 开发包。系统发音分别使用 macOS `AVSpeechSynthesizer`、Windows `System.Speech` 或 Linux eSpeak。

## 更新与发布

正式包启动时会静默检查更新，也可在设置中手动检查；下载和安装由 NSH 的更新提示处理。开发运行不检查更新。

macOS 发布包继续使用 ad-hoc 签名，并保持应用名称 `Cozydict` 和 Bundle ID `io.github.zachzhao1984.cozydict` 不变。用户安装到固定位置后，更新仍可能要求重新授予辅助功能权限。

发布时递增 `nsh.json` 的 `version` 和 `build`，推送与版本号一致的标签（例如 `v1.0.0`）。GitHub Actions 构建 Linux 和 Windows 的 x86-64、ARM64 包，并在 Linux 上交叉编译 macOS Apple 芯片和 Intel 包，检查签名、应用标识和可执行文件架构。发布时下载上一正式版的对应平台包，使用 NSH 生成差量补丁和 `latest.json`，并同时发布完整包与补丁。匹配上一版本且安装内容未被修改的客户端可下载差量包；没有合适补丁或补丁不可用时回退到完整包。更新清单目前依靠 GitHub 发布权限保护，尚未配置独立签名密钥。

## 词典数据

Cozydict 随应用分发 greypapl 的 [open-learner-dict v1.1.0 官方 SQLite 原包](https://github.com/greypapl/open-learner-dict/releases/tag/v1.1.0)，数据许可为 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)。原包及上游署名文件位于 [`ext/cozydict-native/data/`](ext/cozydict-native/data/)。

英文例句语音使用 [Kanti Tiny](https://github.com/kantiai/kanti-tts)，代码和语音权重采用 Apache-2.0；其发音词典基于 CMU Pronouncing Dictionary。许可和署名文件随应用分发，源码位于 [`ext/cozydict-native/assets/licenses/kanti/`](ext/cozydict-native/assets/licenses/kanti/)。

<details>
<summary>校验与恢复词库</summary>

使用 Python 3.11 或更新版本运行：

```sh
python3 scripts/fetch-dictionary.py
```

- 发布包 SHA-256：`ccf43a3ca2ed35e1fb96d444228beadf2adda2aab2f6d82c14181870e6de6bf3`
- SQLite SHA-256：`8dee23c057038e4170f4a7d25a21d65b5f671c40c33fd4f1f624b7e79990db60`

</details>

## 项目结构

| 路径 | 职责 |
| --- | --- |
| `App.tsx` · `src/` | 应用界面、状态、文案和交互 |
| `theme.json` · `DESIGN.md` | 浅色与深色主题、界面规范 |
| `ext/cozydict-native/` | 词典查询、系统集成与语音 |
| `scripts/fetch-dictionary.py` | 校验或恢复词典数据 |
| `scripts/install-linux.sh` · `scripts/install-windows.ps1` | 下载、校验并安装正式包 |
| `scripts/uninstall-linux.sh` · `scripts/uninstall-windows.ps1` | 卸载应用并保留用户数据 |

界面使用 [Native Shell](https://nsh.dev/) 构建，图标来自 [Lucide](https://lucide.dev)（ISC），经 `nsh-icon` 引入。
