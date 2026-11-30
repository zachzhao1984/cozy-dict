# Lexicon

使用 [Native Shell](https://nsh.dev/) 编写的离线桌面英汉词典。输入英文单词或短语，按回车精确查词，也可从即时前缀候选中选择。词条按义项展示中英释义、双语例句和可点击的同反义词。不同收录类型同时命中时，可切换查看。

## 开发

需要 nsh 0.7.2、Rust 和目标桌面平台的构建工具链。

```sh
nsh check
nsh test
nsh run
```

在目标平台构建分发包，例如在 macOS 上运行 `nsh package --target macos`。Windows 和 Linux 使用各自的目标参数。本机语音使用 macOS `say`、Windows `System.Speech` 或 Linux `eSpeak NG`（兼容 `eSpeak`）。美式和英式发音取决于设备上可用的语音，Linux 需要预先安装其中一种引擎。

## 模块

- `App.tsx`、`src/entry-view.tsx` 和 `src/library-pages.tsx` 提供应用外壳、词条和资料库界面。
- `src/state.ts` 管理搜索请求、结果选择、发音状态和用户操作。`src/user-data.ts` 通过 nsh 本地存储保存简繁偏好、历史和收藏。
- `ext/lexicon-native` 在后台线程查询只读 SQLite，并调用系统语音。首次查词时解压随应用分发的数据库到内存。启动和查词均可离线使用。

## 词典数据

随应用分发的是 greypapl 的 [open-learner-dict v0.10.0 官方 SQLite 原包](https://github.com/greypapl/open-learner-dict/releases/tag/v0.10.0)，许可为 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)。原包与上游署名文件位于 `ext/lexicon-native/data/`。可以运行 `python3 scripts/fetch-dictionary.py` 校验或恢复原包，需要 Python 3.11 或更新版本。词库内容随上游覆盖范围提供，冷僻词简释、短语及专名可能缺少英文释义、例句、同义词或反义词。

- 发布包 SHA-256 `45e259dc63cb8df59d77402293c0f5690c80074df4824dc22653a67a6833e05c`
- SQLite SHA-256 `fbce8629858e0f4b3bccaf4d6df63e9a73c1a73eb0086fa582686183f8c8fd50`
