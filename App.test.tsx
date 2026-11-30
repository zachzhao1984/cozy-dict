import { expect, open, test } from "nsh/test";

const desktop = { platform: "macos", width: 1180, height: 800 } as const;

test("looks up real entries, examples and relations offline", async () => {
  const spoken: string[][] = [];
  const app = await open("./App.tsx", {
    ...desktop,
    modules: { "lexicon-native": { "Speech.speak": (word: string, accent: string) => { spoken.push([word, accent]); } } },
  });
  await app.setNetworkState({ kind: "none" });
  await app.waitFor("text:resilient");
  await app.type("id:search-input", "softw");
  await app.waitFor("label:software");
  await app.press("label:software");
  await app.waitFor("text:programs used by a computer");
  expect(app.texts()).toContain("软件, 软件程序");
  expect(app.texts()).toContain("You need to install new software on your computer.");
  expect(app.texts()).toContain("同义词");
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

test("shows multiple routes and reopens the selected entry from favorites", async () => {
  const app = await open("./App.tsx", desktop);
  await app.waitFor("text:resilient");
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
  await app.waitFor("text:有韌性的, 適應力強的, 能迅速恢復的");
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
  expect(app.texts()).toContain("搭配");
  await app.waitUntil(() => Boolean(app.storage()["lexicon.user.v2"]));
  expect(JSON.parse(app.storage()["lexicon.user.v2"])).toEqual({
    variant: legacyData.variant,
    history: ["heavy rain", "software"],
    favorites: legacyData.favorites,
  });
  expect(app.storage()["lexicon.user.v1"]).toBe(legacyJson);
});
