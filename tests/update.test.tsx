import { expect, open, test } from "nsh/test";

const fixture = "./fixtures/update.tsx";

test("native update preferences report a missing data directory", async () => {
  const app = await open("./fixtures/native-update.tsx");
  await app.waitFor("text:error: Error: Application data directory unavailable");
});

test("update ring follows download progress and installs on quit", async () => {
  const app = await open(fixture, { width: 900, height: 700 });
  await app.press("label:check");
  await app.waitFor("id:update-download");
  expect(app.texts()).toContain("Release notes");
  await app.press("id:update-download");
  await app.waitFor("id:update-progress");
  await app.press("label:progress");
  await app.waitFor("text:25%");
  await app.press("label:unknown");
  await app.waitFor("text:已下载 0.5 MB");
  await app.press("label:check");
  expect(app.texts()).toContain("1");
  await app.press("label:finish");
  await app.waitFor("id:update-on-quit");
  await app.press("id:update-on-quit");
  await app.waitFor("text:更新将在退出应用时安装。");
  expect(app.texts()).toContain("1");
});

test("update skip and automatic choices survive quiet checks", async () => {
  const app = await open(fixture, { width: 900, height: 700 });
  await app.press("label:check");
  await app.waitFor("id:update-skip");
  await app.press("id:update-skip");
  await app.waitFor("id:update-overlay", { state: "gone" });
  await app.press("label:quiet");
  await app.waitFor("text:2");
  expect(app.shows("id:update-overlay")).toBe(false);
  await app.press("label:check");
  await app.waitFor("id:update-automatic");
  await app.press("id:update-automatic");
  await app.waitUntil(() => app.accessibility("id:update-automatic")?.checked === "true");
  await app.press("id:update-later");
  await app.waitFor("id:update-overlay", { state: "gone" });
  // A skipped version remains skipped even when automatic updates are enabled.
  await app.press("label:quiet");
  await app.waitFor("text:4");
  expect(app.shows("id:update-overlay")).toBe(false);
  await app.press("label:new version");
  await app.press("label:quiet");
  await app.waitFor("id:update-progress");
  await app.press("label:progress");
  await app.waitFor("text:25%");
  await app.press("label:finish");
  await app.waitFor("text:更新将在退出应用时安装。");
  expect(app.texts()).toContain("1");
});

test("update reports when the external download page cannot open", async () => {
  const app = await open(fixture, { width: 900, height: 700 });
  await app.press("label:external only");
  await app.press("label:check");
  await app.waitFor("id:update-download");
  await app.press("id:update-download");
  await app.waitFor("text:更新失败，请重试。");
});

test("update preference failure keeps the prompt and existing choice", async () => {
  const app = await open(fixture, { width: 900, height: 700 });
  await app.press("label:check");
  await app.waitFor("id:update-automatic");
  await app.press("label:reject save");
  await app.press("id:update-automatic");
  await app.waitFor("text:无法保存更新设置，请重试。");
  expect(app.accessibility("id:update-automatic")?.checked).toBe("false");
  await app.press("label:allow save");
  await app.press("id:update-automatic");
  await app.waitUntil(() => app.accessibility("id:update-automatic")?.checked === "true");
  expect(app.shows("text:无法保存更新设置，请重试。")).toBe(false);
});
