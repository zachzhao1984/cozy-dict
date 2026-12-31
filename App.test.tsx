import { expect, open, test } from "nsh/test";

const desktop = { platform: "macos", width: 1180, height: 800,
  modules: { "cozydict-native": {
    "DockIcon.set": () => {},
    "DesktopSupport.omarchyAvailable": () => false,
  } },
} as const;

test("sidebar can be hidden and restored without losing the current page", async () => {
  const app = await open("./App.tsx", { ...desktop, reducedMotion: true });
  await app.waitFor("text:record");
  await app.press("id:nav-settings");
  await app.press("id:toggle-sidebar");
  expect(app.shows("id:sidebar")).toBe(false);
  expect(app.shows("id:nav-settings")).toBe(false);
  expect(app.layout("id:toggle-sidebar")!.y + app.layout("id:toggle-sidebar")!.height).toBeLessThanOrEqual(56);
  await app.waitFor("label:展开侧边栏");
  await app.press("id:toggle-sidebar");
  await app.waitFor("id:nav-settings");
  expect(app.layout("id:sidebar")!.width).toBe(176);
  expect(app.layout("id:toggle-sidebar")!.y + app.layout("id:toggle-sidebar")!.height).toBeLessThanOrEqual(56);
  expect(app.accessibility("id:nav-settings")!.selected).toBe(true);
  await app.waitFor("label:收起侧边栏");
  await app.press("id:nav-search");
  await app.waitFor("text:record");
});

test("sidebar toggle remains usable during rapid animated changes", async () => {
  const app = await open("./App.tsx", desktop);
  await app.waitFor("text:record");
  await app.press("id:toggle-sidebar");
  await app.waitFor("label:展开侧边栏");
  await app.press("id:toggle-sidebar");
  await app.waitFor("label:收起侧边栏");
  await app.press("id:toggle-sidebar");
  await app.waitFor("label:展开侧边栏");
  expect(app.shows("id:sidebar")).toBe(false);
});

test("settings tabs group controls and preserve changes when switching", async () => {
  const app = await open("./App.tsx", desktop);
  await app.waitFor("text:record");
  await app.press("id:nav-settings");
  expect(app.shows("id:selection-on")).toBe(true);
  expect(app.shows("id:theme-dark")).toBe(false);
  await app.press("id:settings-tab-display");
  expect(app.shows("id:selection-on")).toBe(false);
  await app.press("id:theme-dark");
  await app.press("id:settings-tab-about");
  expect(app.shows("id:theme-dark")).toBe(false);
  await app.waitFor("id:check-updates");
  await app.press("id:settings-tab-display");
  expect(app.viewStyle("id:sidebar")!.backgroundColor).toBe("#131a2bff");
  await app.press("id:settings-tab-general");
  await app.press("id:interface-en");
  await app.waitFor("label:General");
  await app.waitFor("label:Display");
  await app.waitFor("label:About");
});

test("background transparency previews, persists, and keeps content opaque", async () => {
  const app = await open("./App.tsx", { ...desktop, reducedMotion: true });
  await app.waitFor("text:record");
  await app.press("id:nav-settings");
  await app.press("id:settings-tab-display");
  await app.waitFor("label:背景透明度");
  expect(app.texts("id:background-transparency-value")).toEqual(["0%"]);
  await app.drag("label:背景透明度", { x: 150, y: 0 });
  await app.waitUntil(() => JSON.parse(app.storage()["lexicon.user.v2"] || "{}").backgroundTransparency > 0);
  const value = JSON.parse(app.storage()["lexicon.user.v2"]).backgroundTransparency;
  expect(app.texts("id:background-transparency-value")).toEqual([`${value}%`]);
  expect(app.viewStyle("id:app-background")!.backgroundColor!.endsWith("ff")).toBe(false);
  expect(app.viewStyle("id:sidebar")!.backgroundColor!.endsWith("ff")).toBe(false);
  expect(app.spanStyle("text:背景透明度").color.endsWith("ff")).toBe(true);
  const stored = app.storage()["lexicon.user.v2"];
  const reopened = await open("./App.tsx", { ...desktop, storage: { "lexicon.user.v2": stored }, reducedMotion: true });
  await reopened.waitFor("text:record");
  await reopened.press("id:nav-settings");
  await reopened.press("id:settings-tab-display");
  await reopened.waitFor(`text:${value}%`);
  expect(reopened.viewStyle("id:app-background")!.backgroundColor!.endsWith("ff")).toBe(false);
});

test("Windows explains why background transparency is unavailable", async () => {
  const app = await open("./App.tsx", { ...desktop, platform: "windows", reducedMotion: true });
  await app.waitFor("text:record");
  await app.press("id:nav-settings");
  await app.press("id:settings-tab-display");
  await app.waitFor("text:Windows 暂不支持调整背景透明度。");
  expect(app.accessibility("label:背景透明度")!.disabled).toBe(true);
});

test("looks up real entries, examples and relations offline", async () => {
  const spoken: string[][] = [];
  const app = await open("./App.tsx", {
    ...desktop,
    modules: { "cozydict-native": { "DockIcon.set": () => {}, "Speech.speak": (word: string, accent: string) => { spoken.push([word, accent]); } } },
  });
  await app.setNetworkState({ kind: "none" });
  await app.waitFor("text:record");
  await app.type("id:search-input", "softw");
  await app.waitFor("label:software");
  await app.press("label:software");
  await app.waitFor("text:programs used by a computer");
  expect(app.texts()).toContain("软件, 软件程序");
  expect(app.texts()).toContain("You need to install new software on your computer.");
  expect(app.texts()).toContain("同近义词");
  expect(app.texts()).toContain("反义词");
  await app.press("id:speak-en-US");
  await app.press("id:speak-en-GB");
  expect(spoken).toEqual([["software", "en-US"], ["software", "en-GB"]]);
  expect(app.requests()).toEqual([]);
  await app.press("id:nav-settings");
  await app.press("id:traditional");
  await app.press("id:nav-search");
  await app.waitFor("text:軟體, 軟體程式");
  expect(app.texts()).toContain("你需要在電腦上安裝新軟體。");
  await app.press("label:hardware");
  await app.waitFor("text:hardware");
  expect(app.value("id:search-input")).toBe("hardware");
});

test("plays an example offline with Kanti and keeps word pronunciation separate", async () => {
  const spoken: string[][] = [];
  const app = await open("./App.tsx", {
    ...desktop,
    modules: { "cozydict-native": { "DockIcon.set": () => {}, "Speech.speak": (word: string, accent: string) => { spoken.push([word, accent]); } } },
  });
  await app.setNetworkState({ kind: "none" });
  await app.waitFor("text:record");
  await app.type("id:search-input", "software");
  await app.submit("id:search-input");
  await app.waitFor("text:programs used by a computer");
  await app.press("id:speak-example-1-0");
  await app.waitUntil(() => app.audio().some((call) => call.command === "open"));
  expect(app.accessibility("id:speak-example-1-0")!.disabled).toBe(true);
  expect(app.accessibility("id:speak-en-US")!.disabled).toBe(true);
  expect(spoken).toEqual([]);
  expect(app.requests()).toEqual([]);
  await app.endAudio();
  await app.waitUntil(() => !app.accessibility("id:speak-example-1-0")!.disabled);
  await app.press("id:speak-en-US");
  expect(spoken).toEqual([["software", "en-US"]]);
});

test("shows an example speech failure and permits retry", async () => {
  let calls = 0;
  const app = await open("./App.tsx", {
    ...desktop,
    modules: { "cozydict-native": {
      "DockIcon.set": () => {},
      "Speech.synthesizeExample": () => { calls++; throw new Error("synthesis failed"); },
    } },
  });
  await app.waitFor("text:record");
  await app.type("id:search-input", "software");
  await app.submit("id:search-input");
  await app.waitFor("text:programs used by a computer");
  await app.press("id:speak-example-1-0");
  await app.waitFor("text:例句播放失败，请重试。");
  await app.press("id:speak-example-1-0");
  await app.waitUntil(() => calls === 2);
});

test("reverse lookup finds ranked English words and phrases offline in both Chinese scripts", async () => {
  const app = await open("./App.tsx", desktop);
  await app.setNetworkState({ kind: "none" });
  await app.waitFor("text:record");
  await app.type("id:search-input", "人工智能");
  await app.submit("id:search-input");
  await app.waitFor("text:「人工智能」的英文词条");
  await app.waitFor("id:reverse-result-ph_artificial-intelligence");
  expect(app.texts()).toContain("AI");
  expect(app.layout("id:reverse-result-ph_artificial-intelligence")!.y).toBeLessThan(app.layout("text:prompt")!.y);
  await app.press("id:reverse-result-ph_artificial-intelligence");
  await app.waitFor("id:entry-title");
  expect(app.value("id:search-input")).toBe("artificial intelligence");
  expect(app.shows("id:reverse-results")).toBe(false);
  await app.press("id:history-back");
  await app.waitFor("id:reverse-results");
  expect(app.value("id:search-input")).toBe("人工智能");

  await app.clear("id:search-input");
  await app.type("id:search-input", "軟體");
  await app.press("id:submit-search");
  await app.waitFor("id:reverse-result-w001592");
  expect(app.texts()).toContain("軟體, 軟體程式");
  await app.press("id:reverse-result-w001592");
  await app.waitFor("text:programs used by a computer");

  await app.clear("id:search-input");
  await app.type("id:search-input", "照顾");
  await app.submit("id:search-input");
  await app.waitFor("id:reverse-result-ph_look-after");
  expect(app.texts().filter((text) => text === "care")).toEqual(["care"]);

  await app.clear("id:search-input");
  await app.type("id:search-input", "龘龘龘龘");
  await app.submit("id:search-input");
  await app.waitFor("text:未找到「龘龘龘龘」对应的英文词条。试试近义词或更短的词语。");
  expect(app.requests()).toEqual([]);
});

test("falls back to system speech when online synthesis fails", async () => {
  const calls: string[] = [];
  const app = await open("./App.tsx", {
    ...desktop,
    modules: { "cozydict-native": {
      "DockIcon.set": () => {},
      "Speech.synthesize": (_word: string, accent: string) => { calls.push(`online:${accent}`); throw new Error("offline"); },
      "Speech.speak": (_word: string, accent: string) => { calls.push(`system:${accent}`); },
    } },
  });
  await app.setNetworkState({ kind: "wifi" });
  await app.waitFor("text:record");
  await app.press("id:speak-en-US");
  await app.waitUntil(() => calls.length === 2);
  expect(calls).toEqual(["online:en-US", "system:en-US"]);
});

test("looks up a phrase inflection and its new bilingual example", async () => {
  const app = await open("./App.tsx", desktop);
  await app.waitFor("text:record");
  await app.type("id:search-input", "looked after");
  await app.submit("id:search-input");
  await app.waitFor("text:to take care of");
  expect(app.texts()).toContain("Could you look after my cat while I'm away this weekend?");
  expect(app.texts()).toContain("这周末我不在，你能帮我照顾一下猫吗？");
});

test("favorite toggle saves, restores and works with reduced motion", async () => {
  const app = await open("./App.tsx", { ...desktop, reducedMotion: true });
  await app.waitFor("text:record");
  expect(app.accessibility("id:favorite-word")!.selected).toBe(false);
  await app.press("id:favorite-word");
  await app.waitFor("label:已收藏");
  expect(app.accessibility("id:favorite-word")!.selected).toBe(true);
  await app.waitUntil(() => JSON.parse(app.storage()["lexicon.user.v2"] || "{}").favorites?.length === 1);
  const saved = app.storage()["lexicon.user.v2"];
  const reopened = await open("./App.tsx", { ...desktop, storage: { "lexicon.user.v2": saved }, reducedMotion: true });
  await reopened.waitFor("label:已收藏");
  expect(reopened.accessibility("id:favorite-word")!.selected).toBe(true);
  await reopened.press("id:favorite-word");
  await reopened.waitFor("label:收藏");
  expect(reopened.accessibility("id:favorite-word")!.selected).toBe(false);
  await reopened.waitUntil(() => JSON.parse(reopened.storage()["lexicon.user.v2"] || "{}").favorites?.length === 0);
});

test("library pages show empty state and return to search", async () => {
  const app = await open("./App.tsx", desktop);
  await app.waitFor("text:record");
  await app.press("id:nav-history");
  await app.waitFor("text:查过的词会显示在这里。");
  expect(app.texts()).toContain("0 个词条");
  await app.press("id:nav-favorites");
  await app.waitFor("text:收藏的词会显示在这里。");
  expect(app.texts()).toContain("0 个词条");
  await app.press("id:library-search");
  await app.waitFor("text:record");
});

test("history list selects an entry after scrolling recycled rows", async () => {
  const history = [...Array.from({ length: 40 }, (_, index) => `sampleword${index}`), "software"];
  const app = await open("./App.tsx", { ...desktop, width: 780, colorScheme: "dark", storage: {
    "lexicon.user.v2": JSON.stringify({ history, favorites: [], variant: "simplified", interfaceLanguage: "zh", theme: "system" }),
  } });
  await app.waitFor("text:record");
  await app.setViewport(780, 800);
  await app.press("id:nav-history");
  await app.waitFor("text:41 个词条");
  expect(app.shows("label:sampleword0")).toBe(true);
  expect(app.layout("id:history-list")!.width).toBeLessThanOrEqual(780 - 176);
  expect(app.layout("label:sampleword0")!.clipped).toBe(false);
  await app.scroll("id:history-list", 5000);
  await app.waitFor("label:software");
  const softwareY = app.layout("label:software")!.y;
  await app.press("id:history-favorite-software");
  await app.waitUntil(() => app.accessibility("id:history-favorite-software")!.selected === true);
  expect(app.shows("label:software")).toBe(true);
  expect(Math.abs(app.layout("label:software")!.y - softwareY)).toBeLessThan(1);
  await app.press("label:software");
  await app.waitFor("text:programs used by a computer");
  expect(app.shows("id:entry-title")).toBe(true);
  await app.press("id:history-remove-software");
  await app.waitUntil(() => JSON.parse(app.storage()["lexicon.user.v2"] || "{}").history?.length === 40);
  const remaining = JSON.parse(app.storage()["lexicon.user.v2"]).history;
  expect(remaining.includes("software")).toBe(false);
  expect(remaining.includes("sampleword39")).toBe(true);
});

test("history shows brief rows, selects the first record, and toggles favorites from the list", async () => {
  const app = await open("./App.tsx", { ...desktop, storage: {
    "lexicon.user.v2": JSON.stringify({ history: ["record", "software"], favorites: [], variant: "simplified", interfaceLanguage: "zh", theme: "system" }),
  } });
  await app.waitFor("text:record");
  await app.press("id:nav-history");
  await app.waitFor("text:2 个词条");
  await app.waitFor("id:history-row-record");
  await app.waitFor("id:history-row-software");
  await app.waitFor("text:written information kept about something");
  expect(app.accessibility("id:history-row-record")!.selected).toBe(true);
  expect(app.accessibility("id:history-row-software")!.selected).toBe(false);
  expect(app.viewStyle("id:history-row-record-surface")!.backgroundColor).toBe("#e7eeffff");
  expect(app.layout("id:history-row-record-surface")!.width).toBe(app.layout("id:history-list")!.width - 16);
  await app.hover("id:history-row-record");
  expect(app.viewStyle("id:history-row-record-surface")!.backgroundColor).toBe("#e7eeffff");
  expect(["transparent", undefined]).toContain(app.viewStyle("id:history-row-record")!.backgroundColor);
  await app.hover("id:history-row-software");
  expect(app.viewStyle("id:history-row-software-surface")!.backgroundColor).toBe("#dbe5fbff");
  expect(["transparent", undefined]).toContain(app.viewStyle("id:history-row-software")!.backgroundColor);
  expect(app.texts()).toContain("软件, 软件程序");
  const brief = app.layout("text:软件, 软件程序")!;
  const detail = app.layout("id:entry-pane")!;
  expect(brief.x).toBeLessThan(detail.x);
  expect(app.layout("id:history-list")!.x).toBeLessThan(detail.x);

  expect(app.accessibility("id:history-favorite-software")!.selected).toBe(false);
  await app.press("id:history-favorite-software");
  await app.waitUntil(() => JSON.parse(app.storage()["lexicon.user.v2"] || "{}").favorites?.some((entry: { word: string }) => entry.word === "software"));
  await app.waitUntil(() => app.accessibility("id:history-favorite-software")!.selected === true);
  expect(app.accessibility("id:history-row-record")!.selected).toBe(true);
  expect(app.texts()).toContain("written information kept about something");

  await app.press("id:history-row-software");
  await app.waitFor("text:programs used by a computer");
  expect(app.accessibility("id:history-row-software")!.selected).toBe(true);
  expect(app.accessibility("id:history-row-record")!.selected).toBe(false);
  expect(app.texts()).toContain("You need to install new software on your computer.");
  expect(app.accessibility("id:favorite-word")!.selected).toBe(true);
  await app.press("id:favorite-word");
  await app.waitUntil(() => JSON.parse(app.storage()["lexicon.user.v2"] || "{}").favorites?.length === 0);
  await app.waitUntil(() => app.accessibility("id:history-favorite-software")!.selected === false);
});

test("history entries can be removed without affecting favorites", async () => {
  const app = await open("./App.tsx", { ...desktop, storage: {
    "lexicon.user.v2": JSON.stringify({ history: ["record", "software", "global"],
      favorites: [{ id: "w001592", word: "software", query: "software" }], variant: "simplified", interfaceLanguage: "zh", theme: "system" }),
  } });
  await app.waitFor("text:record");
  await app.press("id:nav-history");
  await app.waitFor("text:3 个词条");
  await app.press("id:history-row-software");
  await app.waitFor("text:programs used by a computer");
  expect(app.layout("id:history-remove-global")!.x).toBeGreaterThan(app.layout("id:history-row-global")!.x);
  await app.press("id:history-remove-global");
  await app.waitFor("text:2 个词条");
  expect(app.accessibility("id:history-row-software")!.selected).toBe(true);
  await app.press("id:history-remove-software");
  await app.waitFor("text:written information kept about something");
  expect(app.accessibility("id:history-row-record")!.selected).toBe(true);
  await app.waitUntil(() => JSON.parse(app.storage()["lexicon.user.v2"] || "{}").history?.join(",") === "record");
  const saved = app.storage()["lexicon.user.v2"];
  expect(JSON.parse(saved).favorites[0].word).toBe("software");
  const reopened = await open("./App.tsx", { ...desktop, storage: { "lexicon.user.v2": saved } });
  await reopened.waitFor("text:record");
  await reopened.press("id:nav-history");
  expect(reopened.shows("id:history-row-software")).toBe(false);
  await reopened.press("id:history-remove-record");
  await reopened.waitFor("text:查过的词会显示在这里。");
  expect(reopened.shows("id:entry-pane")).toBe(false);
});

test("favorites shows brief rows, selects the first favorite, and unfavorites from the list", async () => {
  const app = await open("./App.tsx", { ...desktop, storage: {
    "lexicon.user.v2": JSON.stringify({ history: [], favorites: [
      { id: "w001592", word: "software", query: "software" },
      { id: "w000575", word: "record", query: "record" },
    ], variant: "simplified", interfaceLanguage: "zh", theme: "system" }),
  } });
  await app.waitFor("text:record");
  await app.press("id:nav-favorites");
  await app.waitFor("text:2 个词条");
  await app.waitFor("id:favorites-row-w001592");
  await app.waitFor("id:favorites-row-w000575");
  await app.waitFor("text:programs used by a computer");
  expect(app.accessibility("id:favorites-row-w001592")!.selected).toBe(true);
  expect(app.accessibility("id:favorites-row-w000575")!.selected).toBe(false);
  expect(app.viewStyle("id:favorites-row-w001592-surface")!.backgroundColor).toBe("#e7eeffff");
  expect(app.layout("id:favorites-row-w001592-surface")!.width).toBe(app.layout("id:library-list")!.width - 16);
  expect(app.texts()).toContain("软件, 软件程序");
  expect(app.texts()).toContain("记录, 记载");
  expect(app.layout("id:library-list")!.x).toBeLessThan(app.layout("id:entry-pane")!.x);

  await app.press("id:favorites-row-w000575");
  await app.waitFor("text:written information kept about something");
  expect(app.accessibility("id:favorites-row-w000575")!.selected).toBe(true);
  expect(app.accessibility("id:favorites-favorite-w000575")!.selected).toBe(true);
  await app.press("id:favorites-favorite-w000575");
  await app.waitUntil(() => JSON.parse(app.storage()["lexicon.user.v2"] || "{}").favorites?.length === 1);
  await app.waitUntil(() => !app.shows("id:favorites-row-w000575"));
  await app.waitFor("text:programs used by a computer");
  expect(app.accessibility("id:favorites-row-w001592")!.selected).toBe(true);

  await app.press("id:favorite-word");
  await app.waitUntil(() => JSON.parse(app.storage()["lexicon.user.v2"] || "{}").favorites?.length === 0);
  await app.waitFor("text:收藏的词会显示在这里。");
  expect(app.texts()).toContain("0 个词条");
});

test("shows multiple routes and reopens the selected entry from favorites", async () => {
  const app = await open("./App.tsx", desktop);
  await app.waitFor("text:record");
  expect(app.shows("id:nav-lists")).toBe(false);
  expect(app.shows("id:add-to-list")).toBe(false);
  await app.type("id:search-input", " LEFT ");
  await app.submit("id:search-input");
  await app.waitFor("label:leave (词形还原)");
  await app.press("label:leave (词形还原)");
  await app.waitFor("text:「left」的原形");
  await app.press("id:favorite-word");
  await app.press("id:nav-favorites");
  await app.press("label:leave");
  await app.waitFor("text:「left」的原形");
  await app.press("id:nav-history");
  await app.waitFor("label:left");
});

test("loads legacy preferences, history and favorites and saves only supported data", async () => {
  const legacyData = {
    variant: "traditional",
    history: ["software"],
    favorites: [{ id: "w001592", word: "software", query: "software" }],
    lists: [{ id: "1", name: "Daily words", entries: [] }],
  };
  const legacyJson = JSON.stringify(legacyData);
  const app = await open("./App.tsx", {
    ...desktop,
    width: 780,
    storage: { "lexicon.user.v1": legacyJson },
  });
  await app.waitFor("text:記錄, 記載");
  await app.press("id:nav-history");
  await app.waitFor("label:software");
  await app.press("id:nav-favorites");
  await app.waitFor("label:software");
  await app.press("id:nav-search");
  await app.type("id:search-input", "zzqzzqzzqzzq");
  await app.press("id:submit-search");
  await app.waitFor("text:找不到「zzqzzqzzqzzq」。試試其他拼法或上方的搜尋建議。");
  await app.press("id:clear-search");
  await app.type("id:search-input", "  HEAVY   RAIN  ");
  await app.submit("id:search-input");
  await app.waitFor("text:heavy rain");
  expect(app.shows("id:related-sidebar")).toBe(false);
  await app.waitUntil(() => Boolean(app.storage()["lexicon.user.v2"]));
  expect(JSON.parse(app.storage()["lexicon.user.v2"])).toEqual({
    variant: legacyData.variant,
    interfaceLanguage: "hant",
    theme: "system",
    backgroundTransparency: 0,
    sidebarIcon: "cozydict",
    showMenuBarIcon: true,
    mascotAnimation: true,
    selectionLookup: false,
    selectionModifier: "alt",
    interfaceFont: "",
    readingFont: "",
    history: ["heavy rain", "software"],
    favorites: legacyData.favorites,
  });
  expect(app.storage()["lexicon.user.v1"]).toBe(legacyJson);
});

test("mascot starts after three seconds, shows one sprite, and respects reduced motion", async () => {
  const app = await open("./App.tsx", { ...desktop, clock: {} });
  expect(app.shows("id:walking-cat")).toBe(false);
  expect(app.shows("id:mascot-asleep")).toBe(true);
  expect(app.shows("id:mascot-book")).toBe(true);
  const book = app.layout("id:mascot-book");
  await app.wait(2900);
  expect(app.shows("id:walking-cat")).toBe(false);
  await app.waitFor("id:walking-cat", { timeout: 500 });
  expect(app.shows("id:mascot-asleep")).toBe(false);
  expect(app.layout("id:mascot-book")).toEqual(book);
  const sleep = app.layout("id:mascot-sprites")!;
  const resting = app.layout("id:walking-cat")!;
  expect(sleep.x).toBe(resting.x);
  expect(sleep.y).toBe(resting.y);
  await app.wait(500);
  const awake = app.layout("id:mascot-sprites")!;
  const frame = app.layout("id:walking-cat")!;
  expect(awake.x).toBe(frame.x - frame.width);
  expect(awake.y).toBe(frame.y);
  expect(awake.clipped).toBe(true);
  expect(app.layout("id:mascot-outgoing")).toBeNull();
  await app.wait(2500);
  expect(app.shows("id:walking-cat")).toBe(true);
  expect(app.layout("id:mascot-book")).toEqual(book);
  await app.waitFor("id:walking-cat", { state: "gone", timeout: 55000 });
  expect(app.shows("id:mascot-asleep")).toBe(true);
  expect(app.layout("id:mascot-book")).toEqual(book);
  const reduced = await open("./App.tsx", { ...desktop, clock: {}, reducedMotion: true });
  await reduced.waitFor("text:record");
  await reduced.wait(10000);
  expect(reduced.shows("id:walking-cat")).toBe(false);
});

test("launch at login follows system state and handles failures on desktop platforms", async () => {
  for (const os of ["macos", "windows", "linux"] as const) {
    let enabled = true;
    let reject = false;
    let approval = false;
    const calls: boolean[] = [];
    const app = await open("./App.tsx", { ...desktop, platform: os, modules: {
      ...desktop.modules,
      "nsh": { "appInfo": () => ({ id: "io.github.zachzhao1984.cozydict", name: "Cozydict", version: "1.5.0", build: 12, development: false }) },
      "cozydict-native": { ...desktop.modules["cozydict-native"], "DesktopSupport.trayAvailable": () => false },
      "nsh/desktop": {
        "Application.launchAtLogin": () => enabled,
        "Application.setLaunchAtLogin": (value: boolean) => { calls.push(value); if (reject) throw new Error("denied"); enabled = value && !approval; },
      },
    } });
    await app.waitFor("text:record");
    await app.press("id:nav-settings");
    await app.waitUntil(() => app.accessibility("id:launch-at-login")?.checked === "true");
    expect(calls).toEqual([]);
    await app.press("id:launch-at-login");
    await app.waitUntil(() => calls.length === 1 && app.accessibility("id:launch-at-login")?.checked === "false");
    expect(calls).toEqual([false]);
    await app.press("id:launch-at-login");
    await app.waitUntil(() => calls.length === 2 && app.accessibility("id:launch-at-login")?.checked === "true");
    await app.press("id:launch-at-login");
    await app.waitUntil(() => calls.length === 3 && app.accessibility("id:launch-at-login")?.checked === "false");
    approval = true;
    await app.press("id:launch-at-login");
    await app.waitFor("text:请在系统登录项中允许 Cozydict，以完成设置。");
    expect(app.accessibility("id:launch-at-login")?.checked).toBe("false");
    reject = true;
    await app.press("id:launch-at-login");
    await app.waitFor("text:无法更改此设置，请检查系统的启动项设置。");
    expect(app.accessibility("id:launch-at-login")?.checked).toBe("false");
    reject = false;
    approval = false;
    enabled = true;
    await app.press("id:nav-search");
    await app.press("id:nav-settings");
    await app.waitUntil(() => app.accessibility("id:launch-at-login")?.checked === "true");
  }
});

test("login switch stays disabled when system status cannot be read", async () => {
  const app = await open("./App.tsx", { ...desktop, modules: {
    ...desktop.modules,
    "nsh": { "appInfo": () => ({ id: "io.github.zachzhao1984.cozydict", name: "Cozydict", version: "1.5.0", build: 12, development: false }) },
    "nsh/desktop": { "Application.launchAtLogin": () => { throw new Error("unavailable"); } },
  } });
  await app.waitFor("text:record");
  await app.press("id:nav-settings");
  await app.waitFor("text:无法更改此设置，请检查系统的启动项设置。");
  expect(app.enabled("id:launch-at-login")).toBe(false);
});

test("launch at login is unavailable in development", async () => {
  const app = await open("./App.tsx", desktop);
  await app.waitFor("text:record");
  await app.press("id:nav-settings");
  await app.waitFor("text:仅在安装后的应用中可用。");
  expect(app.enabled("id:launch-at-login")).toBe(false);
});

test("mascot animation can be stopped, restored after restart, and turned on again", async () => {
  const app = await open("./App.tsx", { ...desktop, clock: {} });
  await app.press("id:nav-settings");
  await app.waitFor("id:walking-cat", { timeout: 10000 });
  await app.press("id:settings-tab-display");
  expect(app.accessibility("id:mascot-animation")).toMatchObject({ role: "switch", checked: "true" });
  await app.press("id:mascot-animation");
  expect(app.shows("id:walking-cat")).toBe(false);
  expect(app.shows("id:mascot-asleep")).toBe(true);
  await app.waitUntil(() => JSON.parse(app.storage()["lexicon.user.v2"] || "{}").mascotAnimation === false);
  await app.wait(10000);
  expect(app.shows("id:walking-cat")).toBe(false);

  const reopened = await open("./App.tsx", { ...desktop, clock: {}, storage: app.storage() });
  await reopened.press("id:nav-settings");
  await reopened.press("id:settings-tab-display");
  await reopened.waitUntil(() => reopened.accessibility("id:mascot-animation")?.checked === "false");
  await reopened.wait(10000);
  expect(reopened.shows("id:walking-cat")).toBe(false);
  await reopened.press("id:mascot-animation");
  await reopened.waitFor("id:walking-cat", { timeout: 3500 });
  expect(reopened.accessibility("id:mascot-animation")?.checked).toBe("true");
});

test("font preferences apply independently and survive restart", async () => {
  const app = await open("./App.tsx", desktop);
  await app.waitFor("text:record");
  await app.press("id:nav-settings");
  // Typing filters the installed families the picker lists; Return chooses the highlighted match.
  // The chosen family differs by platform, so read it back instead of naming one.
  await app.press("id:settings-tab-display");
  await app.type("id:interface-font", "a");
  await app.keyboard.press("return");
  const interfaceFont = app.value("id:interface-font") ?? "";
  expect(interfaceFont).not.toBe("");
  await app.waitUntil(() => JSON.parse(app.storage()["lexicon.user.v2"] || "{}").interfaceFont === interfaceFont);
  await app.type("id:reading-font", "e");
  await app.keyboard.press("return");
  const readingFont = app.value("id:reading-font") ?? "";
  expect(readingFont).not.toBe("");
  await app.waitUntil(() => JSON.parse(app.storage()["lexicon.user.v2"] || "{}").readingFont === readingFont);
  await app.press("id:nav-search");
  await app.waitFor("text:written information kept about something");
  expect(app.spanStyle("text:record >> nth=0").fontFamily).toBe(interfaceFont);
  expect(app.spanStyle("text:written information kept about something").fontFamily).toBe(readingFont);
  expect(app.spanStyle("text:医院为每位病人都保存记录。").fontFamily).toBe(readingFont);
  const reopened = await open("./App.tsx", { ...desktop, storage: { "lexicon.user.v2": app.storage()["lexicon.user.v2"] } });
  await reopened.waitFor("text:written information kept about something");
  expect(reopened.spanStyle("text:record >> nth=0").fontFamily).toBe(interfaceFont);
  expect(reopened.spanStyle("text:written information kept about something").fontFamily).toBe(readingFont);
  await reopened.press("id:nav-settings");
  await reopened.press("id:settings-tab-display");
  await reopened.press("id:reading-font-clear");
  await reopened.waitUntil(() => JSON.parse(reopened.storage()["lexicon.user.v2"] || "{}").readingFont === "");
  await reopened.press("id:nav-search");
  await reopened.waitFor("text:written information kept about something");
  expect(reopened.spanStyle("text:written information kept about something").fontFamily).toBe("system-ui");
  expect(reopened.spanStyle("text:record >> nth=0").fontFamily).toBe(interfaceFont);
});

test("shows the entry's level and localized exam tags", async () => {
  const app = await open("./App.tsx", desktop);
  await app.waitFor("text:record");
  for (const tag of ["A2", "中考", "高考", "四级", "六级", "考研"]) {
    expect(app.texts()).toContain(tag);
  }
  expect(app.layout("text:A2")!.y).toBeGreaterThan(app.layout("id:entry-title")!.y);
  expect(app.layout("text:A2")!.x).toBeGreaterThan(app.layout("id:speak-en-GB")!.x);
  await app.press("id:nav-settings");
  await app.press("id:interface-en");
  await app.press("id:nav-search");
  await app.waitFor("text:CET-4");
  expect(app.texts()).toContain("Zhongkao");
  expect(app.texts()).toContain("Gaokao");
  expect(app.texts()).toContain("CET-6");
  expect(app.texts()).toContain("Postgraduate");
});

test("shows Chinese above English with matching definition styles", async () => {
  const app = await open("./App.tsx", desktop);
  await app.waitFor("text:written information kept about something");
  const chinese = "text:记录, 记载";
  const english = "text:written information kept about something";
  expect(app.layout(chinese)!.y).toBeLessThan(app.layout(english)!.y);
  expect(app.spanStyle(chinese)!.fontSize).toBe(app.spanStyle(english)!.fontSize);
  expect(app.spanStyle(chinese)!.color).toBe(app.spanStyle(english)!.color);
  expect(app.shows("text:中英释义")).toBe(false);
  await app.waitFor("text:[C]");
  expect(app.layout("text:[C] >> nth=0")!.x).toBeLessThan(app.layout(chinese)!.x);
  expect(app.shows("id:sense-number-1")).toBe(true);
  expect(app.shows("id:sense-number-3")).toBe(true);
  expect(app.layout("id:sense-number-1")!.x).toBeGreaterThan(app.layout(chinese)!.x);
  expect(app.layout("id:sense-number-1")!.y).toBe(app.layout(chinese)!.y);
  await app.press("label:动词");
  await app.waitFor("text:[vt.]");
  expect(app.shows("id:sense-number-1")).toBe(true);
  expect(app.shows("id:sense-number-2")).toBe(true);
  expect(app.shows("id:sense-number-3")).toBe(false);
});

test("shows word family members and opens an available derivative", async () => {
  const app = await open("./App.tsx", desktop);
  await app.waitFor("text:record");
  await app.waitFor("text:派生");
  expect(app.texts()).toContain("recorder");
  expect(app.texts()).toContain("recording");
  await app.press("label:recorder");
  await app.waitFor("text:recorder");
  expect(app.value("id:search-input")).toBe("recorder");
});

test("navigates visited words and records related lookups", async () => {
  const app = await open("./App.tsx", desktop);
  await app.waitFor("text:record");
  expect(app.enabled("id:history-back")).toBe(false);
  expect(app.enabled("id:history-forward")).toBe(false);
  await app.press("label:recorder");
  await app.waitFor("text:recorder");
  await app.waitUntil(() => Boolean(JSON.parse(app.storage()["lexicon.user.v2"] || "{}").history?.includes("recorder")));
  await app.waitUntil(() => app.enabled("id:history-back"));
  await app.press("id:history-back");
  await app.waitUntil(() => app.enabled("id:history-forward"));
  await app.waitFor("text:record");
  expect(app.enabled("id:history-forward")).toBe(true);
  await app.press("id:history-forward");
  await app.waitFor("text:recorder");
  await app.waitUntil(() => app.enabled("id:history-back"));
  await app.press("id:history-back");
  await app.waitFor("label:on record");
  await app.press("label:on record");
  await app.waitFor("text:on record");
  await app.waitUntil(() => Boolean(JSON.parse(app.storage()["lexicon.user.v2"] || "{}").history?.includes("on record")));
  await app.waitUntil(() => app.enabled("id:history-back"));
  expect(app.enabled("id:history-forward")).toBe(false);
  await app.press("id:history-back");
  await app.waitFor("label:keep a record");
  await app.press("label:keep a record");
  await app.waitFor("text:keep a record");
  await app.waitUntil(() => Boolean(JSON.parse(app.storage()["lexicon.user.v2"] || "{}").history?.includes("keep a record")));
  const history = JSON.parse(app.storage()["lexicon.user.v2"]).history;
  expect(history).toEqual(["keep a record", "on record", "recorder"]);
});

test("navigates back from an unsuccessful lookup", async () => {
  const app = await open("./App.tsx", desktop);
  await app.waitFor("text:record");
  await app.type("id:search-input", "zzqzzqzzqzzq");
  await app.submit("id:search-input");
  await app.waitFor("text:未找到「zzqzzqzzqzzq」。试试其他拼写或上方的搜索候选。");
  expect(app.enabled("id:history-back")).toBe(true);
  await app.press("id:history-back");
  await app.waitUntil(() => app.enabled("id:history-forward"));
  await app.press("id:history-forward");
  await app.waitFor("text:未找到「zzqzzqzzqzzq」。试试其他拼写或上方的搜索候选。");
});

test("switches senses and shows the related blocks", async () => {
  const app = await open("./App.tsx", desktop);
  await app.waitFor("text:record");
  await app.type("id:search-input", "bloom");
  await app.submit("id:search-input");
  await app.waitFor("text:a flower, or the time when flowers open");
  expect(app.texts()).toContain("[C,U]");
  expect(app.texts()).toContain("短语");
  expect(app.texts()).toContain("in bloom");
  expect(app.texts()).toContain("Bloomberg");
  expect(app.shows("text:搭配")).toBe(false);
  expect(app.shows("text:反义词")).toBe(false);
  await app.press("label:动词");
  await app.waitFor("text:to become healthy, happy or successful");
  expect(app.texts()).toContain("[vi.]");
  expect(app.texts()).toContain("to produce flowers");
  expect(app.shows("text:a flower, or the time when flowers open")).toBe(false);
  expect(app.texts()).toContain("繁荣, 兴旺, 茁壮成长");
  expect(app.texts()).toContain("反义词");
  await app.press("label:名词");
  await app.waitFor("text:a flower, or the time when flowers open");
});

test("shows available inflections before the part-of-speech tabs", async () => {
  const app = await open("./App.tsx", desktop);
  await app.waitFor("text:record");
  await app.type("id:search-input", "resume");
  await app.submit("id:search-input");
  await app.waitFor("text:resumed · 过去式");
  for (const text of ["resumes · 复数", "resumes · 三单", "resumed · 过去分词", "resuming · 现在分词"]) {
    expect(app.texts()).toContain(text);
  }
  expect(app.layout("id:inflections")!.y).toBeLessThan(app.layout("label:动词")!.y);
  await app.press("id:clear-search");
  await app.type("id:search-input", "software");
  await app.submit("id:search-input");
  await app.waitFor("text:programs used by a computer");
  expect(app.shows("id:inflections")).toBe(false);
});

test("changes pronunciation with the part of speech", async () => {
  const app = await open("./App.tsx", desktop);
  await app.waitFor("text:record");
  await app.type("id:search-input", "record");
  await app.submit("id:search-input");
  await app.waitFor("label:美 /ˈrɛkɚd/");
  expect(app.texts()).toContain("美 /ˈrɛkɚd/");
  expect(app.texts()).toContain("美 /rɪˈkɔrd/");
  expect(app.texts()).toContain("英 /ˈrekɔːd/");
  expect(app.texts()).toContain("英 /rɪˈkɔːd/");
  expect(app.layout("label:名词 >> text:美 /ˈrɛkɚd/")!.y).toBe(app.layout("label:名词 >> text:英 /ˈrekɔːd/")!.y);
  expect(app.texts()).toContain("written information kept about something");
  expect(app.texts()).toContain("the best result ever achieved");
  await app.press("label:动词");
  await app.waitFor("label:美 /rɪˈkɔrd/");
  expect(app.texts()).toContain("to write down information to keep");
  expect(app.texts()).toContain("to store sound or pictures");
  expect(app.shows("text:written information kept about something")).toBe(false);
  await app.press("label:名词");
  await app.waitFor("label:美 /ˈrɛkɚd/");
  await app.press("id:clear-search");
  await app.type("id:search-input", "lead");
  await app.submit("id:search-input");
  await app.waitFor("label:美 /lid/");
  await app.press("label:名词");
  await app.waitFor("label:美 /lid/ · /lɛd/");
});

test("lays out the sense controls, the favorite and the related blocks", async () => {
  const app = await open("./App.tsx", { ...desktop, colorScheme: "light" });
  await app.waitFor("text:record");
  await app.type("id:search-input", "bloom");
  await app.submit("id:search-input");
  await app.waitFor("text:a flower, or the time when flowers open");

  const sidebar = app.layout("id:sidebar")!;
  const entry = app.layout("id:entry-pane")!;
  const related = app.layout("id:related-sidebar")!;
  const us = app.layout("id:speak-en-US")!;
  const uk = app.layout("id:speak-en-GB")!;
  const favorite = app.layout("id:favorite-word")!;

  expect(sidebar.width).toBe(176);
  expect(entry.x).toBeGreaterThan(sidebar.width);
  // The search row is the title bar the app draws, its field padded above the window edge,
  // with the magnifier at the field's end and the clear icon before it.
  expect(app.layout("id:search-input")!.y).toBeGreaterThanOrEqual(12);
  expect(app.layout("id:submit-search")!.y).toBeGreaterThanOrEqual(14);
  expect(app.layout("id:clear-search")!.x).toBeLessThan(app.layout("id:submit-search")!.x);
  // The field is a short pill, with room to its right for back and forward.
  expect(app.layout("id:search-input")!.width).toBeLessThanOrEqual(320);
  expect(app.layout("id:history-back")!.x).toBeGreaterThan(app.layout("id:submit-search")!.x);
  expect(app.layout("id:history-forward")!.x).toBeGreaterThan(app.layout("id:history-back")!.x);
  expect(app.layout("id:nav-search")!.y).toBeGreaterThanOrEqual(56);
  // The related blocks sit beside the entry, inside the same row.
  expect(related.x).toBeGreaterThan(entry.x + entry.width - 1);
  expect(Math.abs(related.y - entry.y)).toBeLessThan(2);
  // Favorite follows the headword; pronunciation is on the next row.
  expect(favorite.x).toBeGreaterThan(app.layout("id:entry-title")!.x);
  expect(Math.abs((favorite.y + favorite.height / 2) - (app.layout("id:entry-title")!.y + app.layout("id:entry-title")!.height / 2))).toBeLessThan(1);
  expect(favorite.y).toBeLessThan(us.y);
  expect(uk.x).toBeGreaterThan(us.x);

  const light = app.viewStyle("id:sidebar")!;
  expect(light.backgroundColor).toBe("#f0f3fbff");
  await app.setColorScheme("dark");
  await app.waitFor("text:a flower, or the time when flowers open");
  const dark = app.viewStyle("id:sidebar")!;
  expect(dark.backgroundColor).toBe("#131a2bff");

  // Below the layout's breakpoint the related blocks move under the entry.
  await app.setViewport(820, 700);
  const narrowEntry = app.layout("id:entry-pane")!;
  const narrowRelated = app.layout("id:related-sidebar")!;
  expect(narrowRelated.y).toBeGreaterThan(narrowEntry.y + narrowEntry.height - 1);
  expect(narrowRelated.width).toBe(narrowEntry.width);
});

test("keeps the sense controls usable with reduced motion", async () => {
  const app = await open("./App.tsx", { ...desktop, reducedMotion: true });
  await app.waitFor("text:record");
  await app.type("id:search-input", "left");
  await app.submit("id:search-input");
  await app.waitFor("text:on the side of the body where the heart is");
  await app.press("label:副词");
  await app.waitFor("text:towards the left side");
  expect(app.texts()).toContain("向左, 往左");
  expect(app.texts()).toContain("left wing");
});

test("applies the theme, the interface language and the definition language on their own", async () => {
  const app = await open("./App.tsx", desktop);
  await app.waitFor("text:记录, 记载");
  await app.press("id:nav-settings");

  // Theme: fixed light, fixed dark, then the system's.
  await app.press("id:settings-tab-display");
  await app.press("id:theme-dark");
  expect(app.viewStyle("id:sidebar")!.backgroundColor).toBe("#131a2bff");
  await app.press("id:theme-light");
  expect(app.viewStyle("id:sidebar")!.backgroundColor).toBe("#f0f3fbff");
  await app.press("id:theme-system");
  await app.setColorScheme("dark");
  expect(app.viewStyle("id:sidebar")!.backgroundColor).toBe("#131a2bff");
  await app.setColorScheme("light");
  expect(app.viewStyle("id:sidebar")!.backgroundColor).toBe("#f0f3fbff");

  // Interface language: the labels change, the definitions keep their own language.
  await app.press("id:settings-tab-general");
  await app.press("id:interface-en");
  await app.waitFor("text:Interface language");
  expect(app.texts()).toContain("Definition and example language");
  await app.press("id:settings-tab-about");
  expect(app.texts()).toContain("Dictionary data");
  await app.press("id:nav-search");
  await app.waitFor("text:记录, 记载");
  expect(app.shows("text:Definition")).toBe(false);
  expect(app.texts()).toContain("Examples");
  expect(app.shows("text:Not recorded")).toBe(false);

  // Definition language: only the definitions and examples follow it.
  await app.press("id:nav-settings");
  await app.press("id:traditional");
  await app.press("id:nav-search");
  await app.waitFor("text:記錄, 記載");
  expect(app.shows("text:Definition")).toBe(false);
  await app.press("id:nav-settings");
  await app.press("id:interface-hant");
  await app.waitFor("text:釋義和例句語言");
  expect(app.texts()).toContain("介面語言");

  await app.waitUntil(() => Boolean(app.storage()["lexicon.user.v2"]));
  const saved = JSON.parse(app.storage()["lexicon.user.v2"]);
  expect(saved.interfaceLanguage).toBe("hant");
  expect(saved.variant).toBe("traditional");
  expect(saved.theme).toBe("system");
});

test("starts with the saved theme and interface language", async () => {
  const app = await open("./App.tsx", {
    ...desktop,
    colorScheme: "light",
    storage: {
      "lexicon.user.v2": JSON.stringify({
        variant: "simplified",
        interfaceLanguage: "en",
        theme: "dark",
        history: [],
        favorites: [],
      }),
    },
  });
  await app.waitFor("text:Better Words,\nA Brighter You");
  expect(app.texts()).toContain("Search");
  expect(app.viewStyle("id:sidebar")!.backgroundColor).toBe("#131a2bff");
});

test("offers the Omarchy appearance only on Omarchy and follows its theme via nsh-omarchy", async () => {
  let followed = 0;
  let stopped = 0;
  const without = await open("./App.tsx", { ...desktop, modules: { "cozydict-native": {
    "DockIcon.set": () => {}, "DesktopSupport.omarchyAvailable": () => false,
  } } });
  await without.waitFor("text:record");
  await without.press("id:nav-settings");
  await without.press("id:settings-tab-display");
  expect(without.shows("id:theme-omarchy")).toBe(false);
  await without.press("id:theme-system");

  const app = await open("./App.tsx", { ...desktop, modules: {
    "cozydict-native": {
      "DockIcon.set": () => {},
      "DesktopSupport.omarchyAvailable": () => true,
    },
    "nsh-omarchy": {
      "Omarchy.followSystem": () => { followed++; },
      "Omarchy.stopFollowing": () => { stopped++; },
    },
  } });
  await app.waitFor("text:record");
  await app.press("id:nav-settings");
  await app.press("id:settings-tab-display");
  await app.waitFor("id:theme-omarchy");
  expect(app.texts()).toContain("Omarchy");
  await app.press("id:theme-omarchy");
  await app.waitUntil(() => followed === 1);
  expect(app.viewStyle("id:app-background")!.backgroundColor!.endsWith("ff")).toBe(true);
  await app.waitUntil(() => JSON.parse(app.storage()["lexicon.user.v2"] || "{}").theme === "omarchy");
  await app.drag("label:背景透明度", { x: 150, y: 0 });
  await app.waitUntil(() => JSON.parse(app.storage()["lexicon.user.v2"] || "{}").backgroundTransparency > 0);
  expect(app.viewStyle("id:app-background")!.backgroundColor!.endsWith("ff")).toBe(false);
  await app.press("id:theme-system");
  await app.waitUntil(() => stopped === 1);
  expect(app.viewStyle("id:app-background")!.backgroundColor!.endsWith("ff")).toBe(false);
  await app.setColorScheme("dark");
  expect(app.viewStyle("id:sidebar")!.backgroundColor!.endsWith("ff")).toBe(false);
});

test("does not keep the Omarchy appearance when Omarchy is unavailable", async () => {
  const app = await open("./App.tsx", {
    ...desktop,
    storage: { "lexicon.user.v2": JSON.stringify({ ...JSON.parse(JSON.stringify({ variant: "simplified", interfaceLanguage: "zh", theme: "omarchy", sidebarIcon: "cozydict", showMenuBarIcon: true, mascotAnimation: true, selectionLookup: false, selectionModifier: "alt", interfaceFont: "", readingFont: "", history: [], favorites: [] })) }) },
    modules: { "cozydict-native": { "DockIcon.set": () => {}, "DesktopSupport.omarchyAvailable": () => false } },
  });
  await app.waitFor("text:record");
  await app.press("id:nav-settings");
  await app.press("id:settings-tab-display");
  expect(app.shows("id:theme-omarchy")).toBe(false);
  expect(app.viewStyle("id:sidebar")!.backgroundColor).toBe("#f0f3fbff");
});

test("persists the selected sidebar icon", async () => {
  const icons: string[] = [];
  const app = await open("./App.tsx", { ...desktop, modules: { "cozydict-native": { "DockIcon.set": (icon: string) => { icons.push(icon); } } } });
  await app.waitFor("text:record");
  await app.press("id:nav-settings");
  await app.press("id:settings-tab-display");
  expect(app.viewStyle("id:sidebar-icon-cozydict")!.backgroundColor).toBe("#e7eeffff");
  await app.press("id:sidebar-icon-gray");
  await app.waitUntil(() => JSON.parse(app.storage()["lexicon.user.v2"] || "{}").sidebarIcon === "gray");
  expect(icons).toEqual(["cozydict", "gray"]);
  const stored = app.storage()["lexicon.user.v2"];
  const restoredIcons: string[] = [];
  const reopened = await open("./App.tsx", { ...desktop, storage: { "lexicon.user.v2": stored },
    modules: { "cozydict-native": { "DockIcon.set": (icon: string) => { restoredIcons.push(icon); } } } });
  await reopened.waitFor("text:record");
  await reopened.press("id:nav-settings");
  expect(restoredIcons).toEqual(["gray"]);
  await reopened.press("id:settings-tab-display");
  expect(reopened.viewStyle("id:sidebar-icon-gray")!.backgroundColor).toBe("#e7eeffff");
  expect(reopened.viewStyle("id:sidebar-icon-orange")!.backgroundColor).toBe("#fdfdffff");
  await reopened.press("id:sidebar-icon-cozydict");
  await reopened.waitUntil(() => JSON.parse(reopened.storage()["lexicon.user.v2"] || "{}").sidebarIcon === "cozydict");
  expect(restoredIcons).toEqual(["gray", "cozydict"]);
});

test("does not read selected text without accessibility permission", async () => {
  let reads = 0;
  const app = await open("./App.tsx", { ...desktop, modules: { "cozydict-native": {
    "DockIcon.set": () => {}, "Selection.requestPermission": () => false,
    "Selection.trusted": () => false, "Selection.read": () => { reads++; return null; },
  } } });
  await app.waitFor("text:record");
  await app.press("id:nav-settings");
  await app.press("id:selection-on");
  await app.waitFor("text:请在系统设置 → 隐私与安全性 → 辅助功能中允许 Cozydict。");
  await app.wait(700);
  expect(reads).toBe(0);
  expect(app.windowIds().includes("selection-lookup")).toBe(false);
});

test("looks up selected text with the chosen modifier and saves matches to history", async () => {
  let selectionReads = 0;
  let held = "";
  let selectionY = 100;
  let selected = "global";
  const requested: string[] = [];
  const app = await open("./App.tsx", { ...desktop, modules: { "cozydict-native": {
    "DockIcon.set": () => {},
    "Selection.requestPermission": () => true,
    "Selection.trusted": () => true,
    "Selection.read": (modifier: string) => { selectionReads++; requested.push(modifier); return modifier === held ? JSON.stringify({ text: selected, pid: 42, x: 100, y: selectionY, width: 60, height: 20 }) : null; },
  } } });
  await app.waitFor("text:record");
  expect(selectionReads).toBe(0);
  await app.press("id:nav-settings");
  await app.press("id:selection-on");
  await app.waitUntil(() => selectionReads > 0);
  expect(requested[0]).toBe("alt");
  expect(app.windowIds().includes("selection-lookup")).toBe(false);
  held = "alt";
  await app.waitUntil(() => app.windowIds().includes("selection-lookup"));
  await app.waitFor("text:affecting the whole world");
  await app.waitFor("id:selection-ipa-us");
  await app.waitFor("id:selection-ipa-uk");
  expect(app.window("selection-lookup").state()!.bounds.origin).toEqual({ x: 100, y: 128 });
  selectionY = 950;
  await app.waitUntil(() => {
    const state = app.window("selection-lookup").state();
    return !!state && Math.abs(state.bounds.origin.y - (950 - state.bounds.size.height - 8)) < 0.5;
  });
  await app.waitUntil(() => JSON.parse(app.storage()["lexicon.user.v2"] || "{}").selectionLookup === true);
  await app.waitUntil(() => JSON.parse(app.storage()["lexicon.user.v2"] || "{}").history?.[0] === "global");
  expect(JSON.parse(app.storage()["lexicon.user.v2"]).history).toEqual(["global"]);
  await app.press("id:selection-modifier-control");
  await app.waitUntil(() => JSON.parse(app.storage()["lexicon.user.v2"] || "{}").selectionModifier === "control");
  held = "control";
  await app.waitUntil(() => requested.includes("control"));
  selected = "zzzznotaword";
  await app.waitFor("text:没有找到释义。");
  expect(JSON.parse(app.storage()["lexicon.user.v2"]).history).toEqual(["global"]);
  await app.press("id:selection-off");
  await app.waitUntil(() => !app.windowIds().includes("selection-lookup"));
  const count = selectionReads;
  await app.wait(800);
  expect(selectionReads).toBe(count);
  const reopened = await open("./App.tsx", { ...desktop, storage: app.storage() });
  await reopened.waitFor("text:record");
  await reopened.press("id:nav-settings");
  await reopened.waitUntil(() => reopened.viewStyle("id:selection-modifier-control")?.backgroundColor === "#fdfdffff");
});

test("closes selection panel on an outside press and does not reopen the same selection", async () => {
  let outside = false;
  let selected = "global";
  let watches = 0;
  let stops = 0;
  const app = await open("./App.tsx", { ...desktop, modules: { "cozydict-native": {
    "DockIcon.set": () => {}, "Selection.requestPermission": () => true, "Selection.trusted": () => true,
    "Selection.read": () => JSON.stringify({ text: selected, pid: 42, x: 100, y: 100, width: 60, height: 20 }),
    "Selection.watchOutsidePress": () => { watches++; },
    "Selection.takeOutsidePress": () => { const value = outside; outside = false; return value; },
    "Selection.stopOutsidePress": () => { stops++; },
  } } });
  await app.waitFor("text:record");
  await app.press("id:nav-settings");
  await app.press("id:selection-on");
  await app.waitUntil(() => app.windowIds().includes("selection-lookup"));
  expect(watches).toBeGreaterThan(0);
  await app.wait(250);
  expect(app.windowIds().includes("selection-lookup")).toBe(true);
  const beforeSettingsChange = stops;
  await app.press("id:settings-tab-display");
  await app.press("id:theme-dark");
  await app.waitUntil(() => JSON.parse(app.storage()["lexicon.user.v2"] || "{}").theme === "dark");
  expect(stops).toBe(beforeSettingsChange);
  outside = true;
  await app.waitUntil(() => !app.windowIds().includes("selection-lookup"));
  expect(stops).toBeGreaterThan(0);
  await app.wait(800);
  expect(app.windowIds().includes("selection-lookup")).toBe(false);
  selected = "software";
  await app.waitUntil(() => app.windowIds().includes("selection-lookup"));
  await app.waitFor("text:programs used by a computer");
  await app.press("id:settings-tab-general");
  await app.press("id:selection-off");
  await app.waitUntil(() => !app.windowIds().includes("selection-lookup"));
});

test("Windows selection lookup opens a panel and stops when disabled", async () => {
  let reads = 0;
  let outside = false;
  const app = await open("./App.tsx", { ...desktop, platform: "windows", modules: { "cozydict-native": {
    "DockIcon.set": () => {}, "Selection.requestPermission": () => true, "Selection.trusted": () => true,
    "Selection.read": () => { reads++; return JSON.stringify({ text: "global", pid: 42, x: 100, y: 100, width: 0, height: 0 }); },
    "Selection.watchOutsidePress": () => {},
    "Selection.takeOutsidePress": () => { const result = outside; outside = false; return result; },
    "Selection.stopOutsidePress": () => {},
  } } });
  await app.waitFor("text:record");
  await app.press("id:nav-settings");
  await app.waitFor("text:在支持选区的其他应用中按住所选按键并划选英文；成功查词会保存在本机历史中。");
  expect(reads).toBe(0);
  await app.press("id:selection-on");
  await app.waitUntil(() => app.windowIds().includes("selection-lookup"));
  await app.waitFor("text:affecting the whole world");
  outside = true;
  await app.waitUntil(() => !app.windowIds().includes("selection-lookup"));
  await app.press("id:selection-off");
  const count = reads;
  await app.wait(800);
  expect(reads).toBe(count);
});

test("Linux selection lookup reads the Wayland selection, places the panel, and closes when cleared", async () => {
  let reads = 0;
  let primes = 0;
  let selected = "global";
  const placed: number[][] = [];
  const app = await open("./App.tsx", { ...desktop, platform: "linux", modules: { ...desktop.modules, "cozydict-native": {
    ...desktop.modules["cozydict-native"],
    "Selection.requestPermission": () => true,
    "Selection.prime": () => { primes++; },
    "Selection.trusted": () => true,
    "Selection.read": () => { reads++; return selected ? JSON.stringify({ text: selected, pid: 42, x: 120, y: 80, width: 0, height: 0 }) : null; },
    "Selection.watchOutsidePress": () => {},
    "Selection.placePanel": (x: number, y: number, width: number, height: number) => { placed.push([x, y, width, height]); },
    "Selection.stopOutsidePress": () => {},
  } } });
  await app.waitFor("text:record");
  await app.press("id:nav-settings");
  await app.waitFor("text:在任意应用中选中英文并松开鼠标，即可通过 Wayland 主选区查词。面板在鼠标附近显示；成功查词会保存在本机历史中。");
  expect(app.shows("id:selection-modifier-alt")).toBe(false);
  expect(reads).toBe(0);
  await app.press("id:selection-on");
  await app.waitUntil(() => primes > 0 && reads > 0 && app.windowIds().includes("selection-lookup"));
  await app.waitFor("text:affecting the whole world");
  expect(app.window("selection-lookup").state()!.bounds.origin).toEqual({ x: 120, y: 88 });
  const placedLast = placed.at(-1)!;
  expect(placedLast.slice(0, 3)).toEqual([120, 88, 360]);
  expect(placedLast[3]).toBeGreaterThan(100);
  expect(placedLast[3]).toBeLessThanOrEqual(240);
  await app.waitUntil(() => JSON.parse(app.storage()["lexicon.user.v2"] || "{}").history?.[0] === "global");
  selected = "";
  await app.waitUntil(() => !app.windowIds().includes("selection-lookup"));
  selected = "software";
  await app.waitUntil(() => app.windowIds().includes("selection-lookup"));
  await app.waitFor("text:programs used by a computer");
  await app.press("id:selection-off");
  await app.waitUntil(() => !app.windowIds().includes("selection-lookup"));
});

test("gives headword descenders room", async () => {
  const app = await open("./App.tsx", desktop);
  await app.waitFor("text:record");
  await app.type("id:search-input", "global");
  await app.submit("id:search-input");
  await app.waitFor("id:entry-title");
  const style = app.spanStyle("text:global >> nth=0");
  expect(style.fontSize).toBe(60);
  expect(style.lineHeight).toBe(76);
  expect(app.layout("id:entry-title")!.height).toBe(76);
});

test("automatic updates are configured in About even when no update is available", async () => {
  let stored = JSON.stringify({ automatic: true, skipped: "1.4.0" });
  const options = { ...desktop, modules: {
    ...desktop.modules,
    "cozydict-native": { ...desktop.modules["cozydict-native"],
      "UpdatePreferences.load": () => stored,
      "UpdatePreferences.save": (value: string) => { stored = value; },
    },
  } };
  const app = await open("./App.tsx", options);
  await app.waitFor("text:record");
  await app.press("id:nav-settings");
  await app.press("id:settings-tab-about");
  await app.waitUntil(() => app.accessibility("id:update-automatic")?.checked === "true");
  await app.press("id:update-automatic");
  await app.waitUntil(() => JSON.parse(stored).automatic === false);
  expect(JSON.parse(stored).skipped).toBe("1.4.0");
  const reopened = await open("./App.tsx", options);
  await reopened.waitFor("text:record");
  await reopened.press("id:nav-settings");
  await reopened.press("id:settings-tab-about");
  await reopened.waitUntil(() => reopened.enabled("id:update-automatic"));
  expect(reopened.accessibility("id:update-automatic")?.checked).toBe("false");
});

test("update settings can retry a failed preference load", async () => {
  let attempts = 0;
  const app = await open("./App.tsx", { ...desktop, modules: { ...desktop.modules,
    "cozydict-native": { ...desktop.modules["cozydict-native"], "UpdatePreferences.load": () => {
      attempts++;
      if (attempts === 1) throw new Error("unavailable");
      return '{"automatic":true}';
    } },
  } });
  await app.waitFor("text:record");
  await app.press("id:nav-settings");
  await app.press("id:settings-tab-about");
  await app.waitFor("id:update-preferences-retry");
  expect(app.enabled("id:update-automatic")).toBe(false);
  await app.press("id:update-preferences-retry");
  await app.waitUntil(() => app.accessibility("id:update-automatic")?.checked === "true");
  expect(app.shows("id:update-preferences-retry")).toBe(false);
});

test("startup and manual update checks share the in-app updater", async () => {
  let checks = 0;
  const app = await open("./App.tsx", { ...desktop, modules: {
    "nsh": { "appInfo": () => ({ id: "io.github.zachzhao1984.cozydict", name: "Cozydict", version: "1.5.0", build: 12, development: false }) },
    "cozydict-native": { ...desktop.modules["cozydict-native"], "UpdatePreferences.load": () => "{}" },
    "nsh/updater": {
      "shellInfo": { version: "1.5.0", build: 12, nshVersion: "0.8.1", packages: false },
      "checkForUpdate": () => { checks += 1; return { version: "2.0.0", url: "https://example.com", canInstall: true, shell: false }; },
    },
  } });
  await app.waitFor("text:record");
  await app.waitFor("id:update-download");
  const overlay = app.layout("id:update-overlay")!;
  const sidebar = app.layout("id:related-sidebar")!;
  expect(overlay.width).toBe(sidebar.width);
  expect(overlay.x + overlay.width).toBe(sidebar.x + sidebar.width);
  expect(app.shows("id:update-automatic")).toBe(false);
  expect(checks).toBe(1);
  await app.press("id:update-later");
  await app.press("id:nav-settings");
  await app.press("id:settings-tab-about");
  await app.press("id:check-updates");
  await app.waitFor("id:update-download");
  expect(checks).toBe(2);
});

test("command-line installation reports success and errors", async () => {
  let fail = false;
  const assets: string[] = [];
  const app = await open("./App.tsx", { ...desktop, modules: {
    "nsh": { "appInfo": { id: "io.github.zachzhao1984.cozydict", name: "Cozydict", version: "1.6.1", build: 14, development: false } },
    "cozydict-native": { ...desktop.modules["cozydict-native"], "CommandLine.install": (asset: string) => {
      assets.push(asset);
      if (fail) throw new Error("existing command");
      return "/home/user/.local/bin/cozydict";
    } },
  } });
  await app.waitFor("text:record");
  await app.press("id:nav-settings");
  await app.press("id:install-cli");
  await app.waitFor("text:已安装： /home/user/.local/bin/cozydict");
  expect(assets).toEqual(["asset:/assets/cozydict-cli.bin"]);
  expect(app.texts()).toContain("如无法直接运行，请将命令所在目录加入 PATH 并重新打开终端。运行 cozydict --help 查看用法。");
  fail = true;
  await app.press("id:install-cli");
  await app.waitFor("text:安装失败： Error: existing command");
  expect(app.shows("text:已安装： /home/user/.local/bin/cozydict")).toBe(false);
});

test("command-line install shows the Windows location and stays disabled in development", async () => {
  const app = await open("./App.tsx", { ...desktop, platform: "windows" });
  await app.waitFor("text:record");
  await app.press("id:nav-settings");
  expect(app.texts()).toContain("安装到 %LOCALAPPDATA%\\Programs\\Cozydict\\bin\\cozydict.exe。");
  expect(app.enabled("id:install-cli")).toBe(false);
});

test("explains why updates are unavailable during development", async () => {
  const app = await open("./App.tsx", desktop);
  await app.waitFor("text:record");
  await app.press("id:nav-settings");
  await app.press("id:settings-tab-about");
  await app.waitFor("text:应用更新仅在正式安装包中可用。");
  expect(app.texts().some((text) => /^Cozydict \d+\.\d+\.\d+/.test(text))).toBe(true);
});

test("Linux tray offers the desktop menu and keeps its setting across restart", async () => {
  const updates: ({ menu: ({ label: string; checked?: boolean } | false)[] } | null)[] = [];
  const app = await open("./App.tsx", { ...desktop, platform: "linux", modules: {
    ...desktop.modules,
    "cozydict-native": { ...desktop.modules["cozydict-native"], "DesktopSupport.trayAvailable": () => true },
    "nsh/desktop": { "Tray.set": (tray: { menu: ({ label: string; checked?: boolean } | false)[] } | null) => { updates.push(tray); } },
  } });
  await app.waitFor("text:record");
  await app.waitUntil(() => updates.some((value) => value !== null));
  const menu = updates.filter((value) => value !== null).at(-1)!.menu.filter((item) => item !== false);
  expect(menu.map((item) => item.label)).toEqual(["打开 Cozydict", "设置", "划词查词", "猫咪动画", "退出"]);
  expect(menu[3].checked).toBe(true);
  await app.press("id:nav-settings");
  await app.waitFor("text:需要系统托盘和 gdbus；GNOME 还需要 AppIndicator 扩展。没有托盘时，关闭窗口会退出应用。");
  await app.press("id:settings-tab-display");
  await app.press("id:mascot-animation");
  await app.waitUntil(() => updates.at(-1)?.menu.filter((item) => item !== false)[3]?.checked === false);
  await app.press("id:settings-tab-general");
  await app.press("id:interface-en");
  await app.waitUntil(() => updates.at(-1)?.menu.filter((item) => item !== false)[0]?.label === "Open Cozydict");
  expect(updates.at(-1)!.menu.filter((item) => item !== false).map((item) => item.label)).toEqual(["Open Cozydict", "Settings", "Look up selected text", "Cat animation", "Quit"]);
  await app.window("main").pressClose();
  expect(app.quit()).toBe(false);
  expect(app.window("main").state()!.visible).toBe(false);
  const reopened = await open("./App.tsx", { ...desktop, platform: "linux", storage: app.storage() });
  await reopened.waitFor("text:record");
  await reopened.press("id:nav-settings");
  await reopened.press("id:menu-bar-hide");
  await reopened.waitUntil(() => JSON.parse(reopened.storage()["lexicon.user.v2"] || "{}").showMenuBarIcon === false);
  await reopened.window("main").pressClose();
  expect(reopened.quit()).toBe(true);
});

test("Linux restores a hidden window if the tray watcher disappears", async () => {
  let available = true;
  const updates: ({ menu: unknown[] } | null)[] = [];
  const app = await open("./App.tsx", { ...desktop, platform: "linux", clock: {}, modules: {
    ...desktop.modules,
    "cozydict-native": { ...desktop.modules["cozydict-native"], "DesktopSupport.trayAvailable": () => available },
    "nsh/desktop": { "Tray.set": (tray: { menu: unknown[] } | null) => { updates.push(tray); } },
  } });
  await app.waitFor("text:record");
  await app.waitUntil(() => updates.some((value) => value !== null));
  await app.window("main").pressClose();
  expect(app.window("main").state()!.visible).toBe(false);
  available = false;
  await app.wait(5500);
  await app.waitUntil(() => app.window("main").state()?.visible === true);
  expect(updates.at(-1)).toBe(null);
  await app.window("main").pressClose();
  expect(app.quit()).toBe(true);
});

test("Linux closes normally when the desktop has no tray watcher", async () => {
  const app = await open("./App.tsx", { ...desktop, platform: "linux", modules: {
    ...desktop.modules,
    "cozydict-native": { ...desktop.modules["cozydict-native"], "DesktopSupport.trayAvailable": () => false },
  } });
  await app.waitFor("text:record");
  await app.window("main").pressClose();
  expect(app.quit()).toBe(true);
});

test("Windows tray keeps the app available and follows its saved setting", async () => {
  const trayUpdates: ({ menu: { label: string; checked?: boolean; onSelect: () => void }[] } | null)[] = [];
  const app = await open("./App.tsx", { ...desktop, platform: "windows", modules: {
    ...desktop.modules,
    "nsh/desktop": { "Tray.set": (tray: { menu: { label: string; onSelect: () => void }[] } | null) => { trayUpdates.push(tray); } },
  } });
  await app.waitFor("text:record");
  await app.waitUntil(() => trayUpdates.some((tray) => tray !== null));
  const tray = trayUpdates.filter((value) => value !== null).at(-1)!;
  expect(tray.menu.map((item) => item.label)).toEqual(["打开 Cozydict", "设置", "划词查词", "猫咪动画", "退出"]);
  expect(tray.menu[2].checked).toBe(false);
  await app.press("id:nav-settings");
  await app.waitFor("text:系统托盘图标");
  await app.press("id:menu-bar-hide");
  await app.waitUntil(() => trayUpdates.at(-1) === null);
  await app.waitUntil(() => JSON.parse(app.storage()["lexicon.user.v2"] || "{}").showMenuBarIcon === false);
  const saved = app.storage()["lexicon.user.v2"];
  await app.window("main").pressClose();
  expect(app.quit()).toBe(true);
  const reopened = await open("./App.tsx", { ...desktop, platform: "windows", storage: { "lexicon.user.v2": saved } });
  await reopened.waitFor("text:record");
  await reopened.press("id:nav-settings");
  await reopened.press("id:menu-bar-show");
  await reopened.waitUntil(() => JSON.parse(reopened.storage()["lexicon.user.v2"] || "{}").showMenuBarIcon === true);
  await reopened.window("main").pressClose();
  expect(reopened.quit()).toBe(false);
  expect(reopened.window("main").state()!.visible).toBe(false);
});

test("all tray menu labels follow the interface language on macOS and Windows", async () => {
  for (const os of ["macos", "windows"] as const) {
    const updates: ({ menu: { label: string; checked?: boolean }[] } | null)[] = [];
    const app = await open("./App.tsx", { ...desktop, platform: os, modules: {
      ...desktop.modules,
      "cozydict-native": { ...desktop.modules["cozydict-native"], "Selection.requestPermission": () => false, "Selection.trusted": () => false },
      "nsh/desktop": { "Tray.set": (tray: { menu: { label: string; checked?: boolean }[] } | null) => { updates.push(tray); } },
    } });
    await app.waitFor("text:record");
    await app.waitUntil(() => updates.at(-1)?.menu[2]?.label === "划词查词");
    await app.press("id:nav-settings");
    expect(updates.at(-1)?.menu[3].checked).toBe(true);
    await app.press("id:settings-tab-display");
    await app.press("id:mascot-animation");
    await app.waitUntil(() => updates.at(-1)?.menu[3].checked === false);
    await app.waitUntil(() => JSON.parse(app.storage()["lexicon.user.v2"] || "{}").mascotAnimation === false);
    await app.press("id:mascot-animation");
    await app.waitUntil(() => updates.at(-1)?.menu[3].checked === true);
    await app.press("id:settings-tab-general");
    await app.press("id:selection-on");
    await app.waitUntil(() => updates.at(-1)?.menu[2]?.checked === true);
    await app.press("id:interface-en");
    await app.waitUntil(() => updates.at(-1)?.menu[2]?.label === "Look up selected text");
    expect(updates.at(-1)?.menu.map((item) => item.label)).toEqual(["Open Cozydict", "Settings", "Look up selected text", "Cat animation", "Quit"]);
    expect(updates.at(-1)?.menu[2]?.checked).toBe(true);
    await app.press("id:interface-hant");
    await app.waitUntil(() => updates.at(-1)?.menu[2]?.label === "劃詞查詞");
    expect(updates.at(-1)?.menu.map((item) => item.label)).toEqual(["開啟 Cozydict", "設定", "劃詞查詞", "貓咪動畫", "結束"]);
    expect(updates.at(-1)?.menu[2]?.checked).toBe(true);
    await app.press("id:interface-zh");
    await app.waitUntil(() => updates.at(-1)?.menu[2]?.label === "划词查词");
    expect(updates.at(-1)?.menu.map((item) => item.label)).toEqual(["打开 Cozydict", "设置", "划词查词", "猫咪动画", "退出"]);
    expect(updates.at(-1)?.menu[2]?.checked).toBe(true);
    await app.press("id:selection-off");
    await app.waitUntil(() => updates.at(-1)?.menu[2]?.checked === false);
  }
});

test("remembers whether the menu bar icon is visible", async () => {
  const trayUpdates: ({ menu: { label: string; checked?: boolean; onSelect: () => void }[] } | null)[] = [];
  const app = await open("./App.tsx", { ...desktop, modules: {
    ...desktop.modules,
    "cozydict-native": { ...desktop.modules["cozydict-native"], "Selection.requestPermission": () => false, "Selection.trusted": () => false },
    "nsh/desktop": { "Tray.set": (tray: { menu: { label: string; checked?: boolean; onSelect: () => void }[] } | null) => { trayUpdates.push(tray); } },
  } });
  await app.waitFor("text:record");
  await app.waitUntil(() => trayUpdates.some((tray) => tray !== null));
  const tray = trayUpdates.filter((value) => value !== null).at(-1)!;
  expect(tray.menu.map((item) => item.label)).toEqual(["打开 Cozydict", "设置", "划词查词", "猫咪动画", "退出"]);
  expect(tray.menu[2].checked).toBe(false);
  await app.press("id:nav-settings");
  await app.press("id:selection-on");
  await app.waitUntil(() => trayUpdates.at(-1)?.menu[2].checked === true);
  await app.press("id:selection-off");
  await app.waitUntil(() => trayUpdates.at(-1)?.menu[2].checked === false);
  await app.waitFor("text:菜单栏图标");
  await app.press("id:menu-bar-hide");
  await app.waitUntil(() => trayUpdates.at(-1) === null);
  await app.waitUntil(() => JSON.parse(app.storage()["lexicon.user.v2"] || "{}").showMenuBarIcon === false);
  const saved = app.storage()["lexicon.user.v2"];
  const reopened = await open("./App.tsx", { ...desktop, storage: { "lexicon.user.v2": saved } });
  await reopened.waitFor("text:record");
  await reopened.press("id:nav-settings");
  expect(reopened.viewStyle("id:menu-bar-hide")!.backgroundColor).toBe("#fdfdffff");
  await reopened.press("id:menu-bar-show");
  await reopened.waitUntil(() => JSON.parse(reopened.storage()["lexicon.user.v2"] || "{}").showMenuBarIcon === true);
});
