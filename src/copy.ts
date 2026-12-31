/** The languages the interface is written in; definitions have their own two-language setting. */
export type InterfaceLanguage = "en" | "zh" | "hant";

type Copy = { en: string; zh: string; hant: string };

/**
 * Every word the interface writes, in the three interface languages. Nothing else in the app
 * holds a user-facing string, so a missing translation is a type error.
 */
export const copy = {
  navSearch: { en: "Search", zh: "查词", hant: "查詞" },
  collapseSidebar: { en: "Hide sidebar", zh: "收起侧边栏", hant: "收合側邊欄" },
  expandSidebar: { en: "Show sidebar", zh: "展开侧边栏", hant: "展開側邊欄" },
  navHistory: { en: "History", zh: "历史", hant: "歷史" },
  navFavorites: { en: "Favorites", zh: "收藏", hant: "收藏" },
  navSettings: { en: "Settings", zh: "设置", hant: "設定" },
  trayOpen: { en: "Open Cozydict", zh: "打开 Cozydict", hant: "開啟 Cozydict" },
  trayQuit: { en: "Quit", zh: "退出", hant: "結束" },
  storageError: {
    en: "Local records couldn't be read or saved.",
    zh: "本地记录读取或保存失败。",
    hant: "本機記錄讀取或儲存失敗。",
  },

  searchLabel: { en: "Search for a Chinese or English word or phrase", zh: "搜索中英文词语或短语", hant: "搜尋中英文詞語或片語" },
  searchPlaceholder: { en: "Search a word or phrase", zh: "输入中文或英文", hant: "輸入中文或英文" },
  goBack: { en: "Back", zh: "后退", hant: "上一頁" },
  goForward: { en: "Forward", zh: "前进", hant: "下一頁" },
  clearSearch: { en: "Clear search", zh: "清空搜索", hant: "清空搜尋" },
  submitSearch: { en: "Search", zh: "查词", hant: "查詞" },
  loadingDictionary: { en: "Reading the dictionary…", zh: "正在读取词典…", hant: "正在讀取詞典…" },
  loadFailed: { en: "The dictionary couldn't be read.", zh: "词典读取失败。", hant: "詞典讀取失敗。" },
  retry: { en: "Retry", zh: "重试", hant: "重試" },

  meanings: { en: "Parts of speech", zh: "词性", hant: "詞性" },
  otherPartOfSpeech: { en: "Other", zh: "其他", hant: "其他" },
  definition: { en: "Definition", zh: "中英释义", hant: "中英釋義" },
  examples: { en: "Examples", zh: "双语例句", hant: "雙語例句" },
  synonyms: { en: "Synonyms", zh: "同近义词", hant: "同近義詞" },
  antonyms: { en: "Antonyms", zh: "反义词", hant: "反義詞" },
  notRecorded: { en: "Not recorded", zh: "暂无收录", hant: "暫無收錄" },
  wordFamily: { en: "Derivatives", zh: "派生", hant: "衍生詞" },
  phraseBlock: { en: "Phrases", zh: "短语", hant: "片語" },
  collocationBlock: { en: "Collocations", zh: "搭配", hant: "搭配" },
  properNameBlock: { en: "Proper names", zh: "专有名词", hant: "專有名詞" },
  similarSpelling: { en: "Similar spelling", zh: "拼写相近", hant: "拼寫相近" },
  favorite: { en: "Favorite", zh: "收藏", hant: "收藏" },
  favorited: { en: "Favorited", zh: "已收藏", hant: "已收藏" },
  playing: { en: "Playing…", zh: "播放中", hant: "播放中" },
  pronounce: { en: "Pronounce", zh: "发音", hant: "發音" },
  playExample: { en: "Play example", zh: "播放例句", hant: "播放例句" },
  exampleSpeechError: { en: "Could not play this example. Please try again.", zh: "例句播放失败，请重试。", hant: "例句播放失敗，請重試。" },
  us: { en: "US", zh: "美", hant: "美" },
  uk: { en: "UK", zh: "英", hant: "英" },
  speechError: {
    en: "Playback failed. Check that an English voice is installed.",
    zh: "发音失败。请检查系统是否安装了对应的英语语音。",
    hant: "發音失敗。請檢查系統是否安裝了對應的英語語音。",
  },
  emptyEntry: { en: "No definition for this entry yet.", zh: "该词条暂无释义。", hant: "這個詞條暫無釋義。" },

  examZk: { en: "Zhongkao", zh: "中考", hant: "中考" },
  examGk: { en: "Gaokao", zh: "高考", hant: "高考" },
  examCet4: { en: "CET-4", zh: "四级", hant: "四級" },
  examCet6: { en: "CET-6", zh: "六级", hant: "六級" },
  examKy: { en: "Postgraduate", zh: "考研", hant: "考研" },
  layerCore: { en: "Main entry", zh: "主词典", hant: "主詞典" },
  inflectionPlural: { en: "plural", zh: "复数", hant: "複數" },
  inflectionThirdPerson: { en: "third person", zh: "三单", hant: "第三人稱單數" },
  inflectionPast: { en: "past", zh: "过去式", hant: "過去式" },
  inflectionPastParticiple: { en: "past participle", zh: "过去分词", hant: "過去分詞" },
  inflectionPresentParticiple: { en: "present participle", zh: "现在分词", hant: "現在分詞" },
  inflectionComparative: { en: "comparative", zh: "比较级", hant: "比較級" },
  inflectionSuperlative: { en: "superlative", zh: "最高级", hant: "最高級" },
  layerInflection: { en: "Inflected form", zh: "词形还原", hant: "詞形還原" },
  layerPhrase: { en: "Phrase", zh: "短语", hant: "片語" },
  layerProper: { en: "Proper name", zh: "专名", hant: "專名" },
  layerCollocation: { en: "Collocation", zh: "搭配", hant: "搭配" },
  layerGloss: { en: "Gloss", zh: "简释", hant: "簡釋" },

  historyTitle: { en: "History", zh: "历史", hant: "歷史" },
  historyIntro: { en: "Return to words you've looked up.", zh: "重温最近查过的词。", hant: "重溫最近查過的單字。" },
  removeHistory: { en: "Remove from history", zh: "从历史中移除", hant: "從歷史記錄中移除" },
  favoritesIntro: { en: "Words you saved for later.", zh: "留住想再看的词。", hant: "留住想再看的單字。" },
  libraryLoading: { en: "Loading your words…", zh: "正在读取词条…", hant: "正在讀取單字…" },
  historyEmpty: { en: "Words you look up appear here.", zh: "查过的词会显示在这里。", hant: "查過的單字會顯示在這裡。" },
  favoritesTitle: { en: "Favorites", zh: "收藏", hant: "收藏" },
  favoritesEmpty: { en: "Words you favorite appear here.", zh: "收藏的词会显示在这里。", hant: "收藏的單字會顯示在這裡。" },
  settingsTitle: { en: "Settings", zh: "设置", hant: "設定" },
  settingsGeneral: { en: "General", zh: "通用", hant: "一般" },
  settingsDisplay: { en: "Display", zh: "显示", hant: "顯示" },
  settingsAbout: { en: "About", zh: "关于", hant: "關於" },
  cliTitle: { en: "Command-line tool", zh: "命令行工具", hant: "命令列工具" },
  cliNote: { en: "Look up words offline from your terminal with cozydict.", zh: "在终端使用 cozydict 离线查词。", hant: "在終端機使用 cozydict 離線查詞。" },
  cliLocationUnix: { en: "Installs to ~/.local/bin/cozydict.", zh: "安装到 ~/.local/bin/cozydict。", hant: "安裝到 ~/.local/bin/cozydict。" },
  cliLocationWindows: { en: "Installs to %LOCALAPPDATA%\\Programs\\Cozydict\\bin\\cozydict.exe.", zh: "安装到 %LOCALAPPDATA%\\Programs\\Cozydict\\bin\\cozydict.exe。", hant: "安裝到 %LOCALAPPDATA%\\Programs\\Cozydict\\bin\\cozydict.exe。" },
  cliInstall: { en: "Install command", zh: "安装命令", hant: "安裝命令" },
  cliInstalling: { en: "Installing…", zh: "正在安装…", hant: "正在安裝…" },
  cliInstalled: { en: "Installed:", zh: "已安装：", hant: "已安裝：" },
  cliPathNote: { en: "Add the command's folder to PATH if needed, then open a new terminal. Run cozydict --help for usage.", zh: "如无法直接运行，请将命令所在目录加入 PATH 并重新打开终端。运行 cozydict --help 查看用法。", hant: "若無法直接執行，請將命令所在目錄加入 PATH 並重新開啟終端機。執行 cozydict --help 查看用法。" },
  cliDevelopment: { en: "Available in the installed app.", zh: "仅在安装后的应用中可用。", hant: "僅在安裝後的應用程式中可用。" },
  cliError: { en: "Installation failed:", zh: "安装失败：", hant: "安裝失敗：" },

  selectionLookup: { en: "Look up selected text", zh: "划词查词", hant: "劃詞查詞" },
  selectionNote: { en: "Hold the chosen key while selecting English text in another app. Requires Accessibility access; successful lookups are saved in local history.", zh: "在其他应用中按住所选按键并划选英文。需要辅助功能权限；成功查词会保存在本机历史中。", hant: "在其他應用程式中按住所選按鍵並選取英文。需要輔助使用權限；成功查詞會儲存在本機歷史中。" },
  selectionNoteWindows: { en: "Hold the chosen key while selecting English text in a supported app. Successful lookups are saved in local history.", zh: "在支持选区的其他应用中按住所选按键并划选英文；成功查词会保存在本机历史中。", hant: "在支援選取文字的其他應用程式中按住所選按鍵並選取英文；成功查詞會儲存在本機歷史中。" },
  selectionNoteLinux: { en: "Select English text in another app and release the mouse to look it up through the Wayland primary selection. The panel opens by the pointer; successful lookups are saved in local history.", zh: "在任意应用中选中英文并松开鼠标，即可通过 Wayland 主选区查词。面板在鼠标附近显示；成功查词会保存在本机历史中。", hant: "在任意應用程式中選取英文並放開滑鼠，即可透過 Wayland 主選區查詞。面板在滑鼠附近顯示；成功查詞會儲存在本機歷史中。" },
  selectionPermissionLinux: { en: "Wayland selection lookup needs a Wayland session and wl-clipboard (wl-paste).", zh: "Wayland 划词需要在 Wayland 会话中运行，并安装 wl-clipboard（wl-paste）。", hant: "Wayland 劃詞需要在 Wayland 工作階段中執行，並安裝 wl-clipboard（wl-paste）。" },
  selectionModifier: { en: "Required key", zh: "触发按键", hant: "觸發按鍵" },
  selectionPermission: { en: "Allow Cozydict in System Settings → Privacy & Security → Accessibility.", zh: "请在系统设置 → 隐私与安全性 → 辅助功能中允许 Cozydict。", hant: "請在系統設定 → 隱私權與安全性 → 輔助使用中允許 Cozydict。" },
  selectionEnable: { en: "On", zh: "开启", hant: "開啟" },
  selectionDisable: { en: "Off", zh: "关闭", hant: "關閉" },
  selectionNotFound: { en: "No definition found.", zh: "没有找到释义。", hant: "找不到釋義。" },
  selectionLoading: { en: "Looking up…", zh: "正在查词…", hant: "正在查詞…" },
  selectionClose: { en: "Close", zh: "关闭", hant: "關閉" },
  menuBarIcon: { en: "Menu bar icon", zh: "菜单栏图标", hant: "選單列圖示" },
  menuBarNote: { en: "Keep Cozydict in the menu bar when its window is closed.", zh: "关闭窗口后，Cozydict 仍可从菜单栏打开。", hant: "關閉視窗後，仍可從選單列開啟 Cozydict。" },
  trayIcon: { en: "System tray icon", zh: "系统托盘图标", hant: "系統匣圖示" },
  trayLinuxNote: { en: "Requires a system tray and gdbus. GNOME needs an AppIndicator extension; without a tray, closing the window quits the app.", zh: "需要系统托盘和 gdbus；GNOME 还需要 AppIndicator 扩展。没有托盘时，关闭窗口会退出应用。", hant: "需要系統匣和 gdbus；GNOME 還需要 AppIndicator 擴充功能。沒有系統匣時，關閉視窗會結束應用程式。" },
  trayNote: { en: "Keep Cozydict in the system tray when its window is closed.", zh: "关闭窗口后，Cozydict 仍可从系统托盘打开。", hant: "關閉視窗後，仍可從系統匣開啟 Cozydict。" },
  show: { en: "Show", zh: "显示", hant: "顯示" },
  hide: { en: "Hide", zh: "隐藏", hant: "隱藏" },
  sidebarIcon: { en: "App icon", zh: "应用图标", hant: "應用程式圖示" },
  sidebarIconNote: { en: "Choose the Dock icon shown while Cozydict is open.", zh: "选择 Cozydict 运行时显示的 Dock 图标。", hant: "選擇 Cozydict 執行時顯示的 Dock 圖示。" },
  iconCozydict: { en: "Cozydict", zh: "Cozydict", hant: "Cozydict" },
  iconOrange: { en: "Orange cat", zh: "橘猫", hant: "橘貓" },
  iconGray: { en: "Gray cat", zh: "灰猫", hant: "灰貓" },
  iconSiamese: { en: "Siamese cat", zh: "暹罗猫", hant: "暹羅貓" },
  iconWhite: { en: "White cat", zh: "白猫", hant: "白貓" },
  theme: { en: "Theme", zh: "主题", hant: "主題" },
  themeNote: { en: "Follow the system or Omarchy's desktop theme, or choose a fixed appearance.", zh: "跟随系统或 Omarchy 桌面主题，也可以选择固定外观。", hant: "跟隨系統或 Omarchy 桌面主題，也可以選擇固定外觀。" },
  backgroundTransparency: { en: "Background transparency", zh: "背景透明度", hant: "背景透明度" },
  backgroundTransparencyNote: { en: "Adjust the window background while keeping text and controls clear.", zh: "调整窗口背景的透明程度，文字和控件保持清晰。", hant: "調整視窗背景的透明程度，文字和控制項保持清晰。" },
  backgroundTransparencyWindows: { en: "Background transparency is not available on Windows yet.", zh: "Windows 暂不支持调整背景透明度。", hant: "Windows 暫不支援調整背景透明度。" },
  themeLight: { en: "Light", zh: "明色", hant: "明色" },
  themeDark: { en: "Dark", zh: "暗色", hant: "暗色" },
  themeSystem: { en: "System", zh: "系统", hant: "跟隨系統" },
  themeOmarchy: { en: "Omarchy", zh: "Omarchy", hant: "Omarchy" },
  launchAtLogin: { en: "Launch at login", zh: "开机启动", hant: "登入時啟動" },
  launchAtLoginNote: { en: "Open Cozydict when you sign in to your computer.", zh: "登录电脑时自动打开 Cozydict。", hant: "登入電腦時自動開啟 Cozydict。" },
  launchAtLoginDevelopment: { en: "Available in an installed application.", zh: "仅在安装后的应用中可用。", hant: "僅在安裝後的應用程式中可用。" },
  launchAtLoginError: { en: "Could not change this setting. Check your system's startup settings.", zh: "无法更改此设置，请检查系统的启动项设置。", hant: "無法更改此設定，請檢查系統的啟動項目設定。" },
  launchAtLoginApproval: { en: "Enable Cozydict in your system's login items to finish.", zh: "请在系统登录项中允许 Cozydict，以完成设置。", hant: "請在系統登入項目中允許 Cozydict，以完成設定。" },
  mascotAnimation: { en: "Cat animation", zh: "猫咪动画", hant: "貓咪動畫" },
  mascotAnimationNote: { en: "Let the cat wander along the bottom of the window. It stays asleep when Reduce Motion is on.", zh: "让猫咪沿窗口底边散步。系统开启减少动态效果时，猫咪会继续睡觉。", hant: "讓貓咪沿視窗底部散步。系統開啟減少動態效果時，貓咪會繼續睡覺。" },
  interfaceFont: { en: "Interface font", zh: "界面字体", hant: "介面字型" },
  readingFont: { en: "Definition and example font", zh: "释义和例句字体", hant: "釋義和例句字型" },
  fontNote: { en: "Choose an installed font family; clearing the choice restores the system font, and unavailable fonts fall back automatically.", zh: "从已安装字体中选择；清除选择恢复系统字体，找不到字体时自动回退。", hant: "從已安裝字型中選擇；清除選擇恢復系統字型，找不到字型時自動回退。" },
  fontPlaceholder: { en: "System font", zh: "系统字体", hant: "系統字型" },
  fontClear: { en: "Clear font selection", zh: "清除字体选择", hant: "清除字型選擇" },
  fontNoMatch: { en: "No installed font matches.", zh: "没有匹配的已安装字体。", hant: "沒有相符的已安裝字型。" },
  fontApply: { en: "Apply", zh: "应用", hant: "套用" },
  interfaceLanguage: { en: "Interface language", zh: "界面语言", hant: "介面語言" },
  interfaceNote: { en: "Changes the app's labels and controls.", zh: "改变应用内的标签和控件文字。", hant: "改變應用內的標籤和控件文字。" },
  definitionsLanguage: { en: "Definition and example language", zh: "释义和例句语言", hant: "釋義和例句語言" },
  definitionsNote: {
    en: "Applies to definitions, examples and their translations.",
    zh: "适用于释义、例句及其译文。",
    hant: "適用於釋義、例句及其譯文。",
  },
  pronunciation: { en: "Pronunciation", zh: "发音", hant: "發音" },
  pronunciationNote: {
    en: "Uses Microsoft Edge's online voices; falls back to an installed system voice when unavailable.",
    zh: "优先使用微软 Edge 在线语音；不可用时使用系统语音。",
    hant: "優先使用微軟 Edge 線上語音；無法使用時改用系統語音。",
  },
  appUpdates: { en: "App updates", zh: "应用更新", hant: "應用程式更新" },
  updatesAutomatic: { en: "Automatically download and install future updates", zh: "以后自动下载并安装更新", hant: "以後自動下載並安裝更新" },
  updatesPreferencesError: { en: "Could not read or save update preferences. Please try again.", zh: "无法读取或保存更新设置，请重试。", hant: "無法讀取或儲存更新設定，請重試。" },
  updatesPreferencesRetry: { en: "Retry loading update settings", zh: "重新读取更新设置", hant: "重新讀取更新設定" },
  checkUpdates: { en: "Check for updates", zh: "检查更新", hant: "檢查更新" },
  updatesDevelopment: { en: "Updates are available in packaged releases.", zh: "应用更新仅在正式安装包中可用。", hant: "應用程式更新僅在正式安裝套件中可用。" },
  updatesUnconfigured: { en: "No update source is configured for this app.", zh: "此应用尚未配置更新源。", hant: "此應用程式尚未設定更新來源。" },
  dictionaryData: { en: "Dictionary data", zh: "词典数据", hant: "詞典資料" },
  source: { en: "Source", zh: "数据来源", hant: "資料來源" },
  license: { en: "License", zh: "数据许可", hant: "資料授權" },
} satisfies Record<string, Copy>;

export type TextKey = keyof typeof copy;

/** The words of a part of speech, by the dictionary's abbreviation. */
export const partsOfSpeech = {
  n: { en: "noun", zh: "名词", hant: "名詞" },
  v: { en: "verb", zh: "动词", hant: "動詞" },
  adj: { en: "adjective", zh: "形容词", hant: "形容詞" },
  adv: { en: "adverb", zh: "副词", hant: "副詞" },
  det: { en: "determiner", zh: "限定词", hant: "限定詞" },
  part: { en: "particle", zh: "小品词", hant: "小品詞" },
  prep: { en: "preposition", zh: "介词", hant: "介詞" },
  pron: { en: "pronoun", zh: "代词", hant: "代詞" },
  conj: { en: "conjunction", zh: "连词", hant: "連詞" },
  num: { en: "numeral", zh: "数词", hant: "數詞" },
  art: { en: "article", zh: "冠词", hant: "冠詞" },
  int: { en: "interjection", zh: "感叹词", hant: "感歎詞" },
  aux: { en: "auxiliary", zh: "助动词", hant: "助動詞" },
  abbr: { en: "abbreviation", zh: "缩写", hant: "縮寫" },
  prefix: { en: "prefix", zh: "前缀", hant: "前綴" },
  suffix: { en: "suffix", zh: "后缀", hant: "後綴" },
  phrase: { en: "phrase", zh: "短语", hant: "片語" },
} satisfies Record<string, Copy>;

/** A part of speech in the interface language, named by the dictionary's abbreviation. */
export function partOfSpeech(abbreviation: string, language: InterfaceLanguage): string {
  const key = abbreviation.replace(/\.$/, "").toLowerCase();
  const name = (partsOfSpeech as Record<string, Copy>)[key];
  return name ? name[language] : abbreviation;
}

/** Copy that names the word being looked up. */
export const sentences = {
  libraryCount: {
    en: (count: string) => `${count} ${count === "1" ? "word" : "words"}`,
    zh: (count: string) => `${count} 个词条`,
    hant: (count: string) => `${count} 個詞條`,
  },
  notFound: {
    en: (term: string) => `No entry for “${term}”. Try another spelling or a suggestion above.`,
    zh: (term: string) => `未找到「${term}」。试试其他拼写或上方的搜索候选。`,
    hant: (term: string) => `找不到「${term}」。試試其他拼法或上方的搜尋建議。`,
  },
  reverseResults: {
    en: (term: string) => `English matches for “${term}”`,
    zh: (term: string) => `「${term}」的英文词条`,
    hant: (term: string) => `「${term}」的英文詞條`,
  },
  reverseNotFound: {
    en: (term: string) => `No English matches for “${term}”. Try another Chinese word or a shorter phrase.`,
    zh: (term: string) => `未找到「${term}」对应的英文词条。试试近义词或更短的词语。`,
    hant: (term: string) => `找不到「${term}」對應的英文詞條。試試近義詞或更短的詞語。`,
  },
  baseForm: {
    en: (term: string) => `Base form of “${term}”`,
    zh: (term: string) => `「${term}」的原形`,
    hant: (term: string) => `「${term}」的原形`,
  },
} satisfies Record<string, Record<InterfaceLanguage, (term: string) => string>>;

export type SentenceKey = keyof typeof sentences;

/** The words of one interface language, by key. */
export function text(key: TextKey, language: InterfaceLanguage): string {
  return copy[key][language];
}

/** Copy that names the word being looked up, in one interface language. */
export function sentence(key: SentenceKey, term: string, language: InterfaceLanguage): string {
  return sentences[key][language](term);
}
