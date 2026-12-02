# Cozydict

使用 [Native Shell](https://nsh.dev/) 编写的离线桌面英汉词典。输入英文单词或短语，按回车精确查词，也可从即时前缀候选中选择。词条按义项分栏，选中的义项显示中英释义、双语例句和可点击的同反义词；右侧分块列出短语、搭配和专有名词。不同收录类型同时命中时，可切换查看。界面颜色、圆角和字体来自 `theme.json` 的语义令牌，浅色和深色外观各一套。系统标题栏已隐藏，应用自己画标题栏，配色跟随主题。设置里可以分别选择主题（明色/暗色/系统）、界面语言（英文/简体中文/繁体中文）和释义语言（简体/繁体），三项互不影响。

## 开发

需要 nsh 0.8.0、Rust 和目标桌面平台的构建工具链。

```sh
nsh check
nsh test
nsh run
```

在目标平台构建分发包，例如在 macOS 上运行 `nsh package --target macos`。Windows 和 Linux 使用各自的目标参数。发音优先使用微软 Edge 在线语音，无法连接时回退到本机语音（macOS `AVSpeechSynthesizer`、Windows `System.Speech` 或 Linux `eSpeak NG`，兼容 `eSpeak`）。在线发音会将所请求的词句发送给微软。离线美式和英式发音取决于设备上可用的语音，Linux 需要预先安装其中一种引擎。

## 应用更新

设置页提供「检查更新」；正式安装包启动时也会静默检查。NSH 的内置提示负责显示版本和更新说明，并让用户选择下载、安装和重启。开发运行不检查更新。更新来源为 GitHub Releases 的 `zachzhao1984/cozy-dict`。

推送与 `nsh.json` 中 `version` 一致的标签（例如 `v1.0.0`）会触发 GitHub Actions，在 Linux x86-64、Windows x86-64、macOS Apple 芯片和 macOS Intel 上分别检查、测试和打包。所有平台成功后，流水线生成 `latest.json` 并发布 GitHub Release。Windows 提供 `Cozydict-<版本>-windows-x86_64-setup.exe` 安装程序，支持开始菜单快捷方式和卸载；同版本 ZIP 供便携使用和应用内更新。新版本应递增 `version` 和 `build`。当前更新清单依靠 GitHub 发布权限保护，未配置独立签名密钥；macOS 包为临时签名，尚未进行 Apple 公证，Windows 安装程序和应用也未进行代码签名，系统可能提示或阻止打开。

## 模块

- `App.tsx`、`src/entry-view.tsx` 和 `src/library-pages.tsx` 提供应用外壳、词条和资料库界面。
- `theme.json` 是设计令牌（`nsh.json` 的 `"theme"`）；`src/ui.tsx` 是应用自己的控件层，包住 `nsh/base`，页面只用它。`src/copy.ts` 保存全部界面文案的英文、简体、繁体三版。`DESIGN.md` 记录版式、动效清单和无障碍约定。
- 图标来自 [Lucide](https://lucide.dev)（ISC 许可），经 [`nsh-icon`](https://github.com/huacnlee/nsh-icon) 引入：`nsh-icon` 负责绘制，`nsh-icon-lucide` 提供图标常量，只有实际 import 的图标进入包体。
- `src/state.ts` 管理搜索请求、结果选择、发音状态和用户操作。`src/user-data.ts` 通过 nsh 本地存储保存简繁偏好、历史和收藏。
- `ext/cozydict-native` 在后台线程查询只读 SQLite，并调用系统语音。首次查词时解压随应用分发的数据库到内存。启动和查词均可离线使用。

## 词典数据

随应用分发的是 greypapl 的 [open-learner-dict v1.0.0 官方 SQLite 原包](https://github.com/greypapl/open-learner-dict/releases/tag/v1.0.0)，许可为 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)。原包与上游署名文件位于 `ext/cozydict-native/data/`。可以运行 `python3 scripts/fetch-dictionary.py` 校验或恢复原包，需要 Python 3.11 或更新版本。词库内容随上游覆盖范围提供，冷僻词简释、短语及专名可能缺少英文释义、例句、同义词或反义词。

- 发布包 SHA-256 `b7a22ea35e8e41177ae5831d3fca9d7a03621500c23d1c7414a64b31d05af45c`
- SQLite SHA-256 `ff27f5e08305f6dee8625dae5b71b017acdb5f92671d09988efefe509319afba`
