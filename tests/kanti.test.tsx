import { expect, open, test } from "nsh/test";

test("plays a Kanti example longer than the short sound limit", async () => {
  const app = await open("./fixtures/kanti-long.tsx");
  await app.press("label:Play long example");
  await app.waitUntil(() => app.audio().some((call) => call.command === "open"));
  expect(app.shows("text:Playing")).toBe(true);
  await app.endAudio();
  await app.waitFor("text:Finished");
});
