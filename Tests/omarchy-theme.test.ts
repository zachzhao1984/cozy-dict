import { expect, test } from "nsh/test";
import baseTheme from "../theme.json";
import { parseOmarchyTheme } from "../src/omarchy-theme";

const keys = Object.keys(baseTheme.cssVars.light);

test("parses Omarchy colors with aliases, derived shades and light mode", () => {
  const palette = parseOmarchyTheme(JSON.stringify({
    name: "legacy-light",
    lightMode: true,
    colors: [
      'mode = "light"',
      'bg = "#fafafa"',
      'fg = "#222222"',
      'accent = "#336699"',
      'selection = "#cccccc"',
      'color8 = "#777777"',
      'color1 = "#cc3333"',
    ].join("\n"),
  }));
  expect(palette).not.toBeNull();
  expect(palette!.mode).toBe("light");
  expect(palette!.tokens.background).toBe("#fafafa");
  expect(palette!.tokens.foreground).toBe("#222222");
  expect(palette!.tokens.primary).toBe("#336699");
  expect(palette!.tokens.sidebar).toBe("#bcbcbc");
  expect(palette!.tokens.destructive).toBe("#cc3333");
  expect(keys.every((key) => typeof palette!.tokens[key] === "string")).toBe(true);
});

test("detects light mode from a light background and rejects invalid themes", () => {
  const palette = parseOmarchyTheme(JSON.stringify({ name: "auto", colors: 'background = "#ffffff"\nforeground = "#111111"' }));
  expect(palette!.mode).toBe("light");
  expect(parseOmarchyTheme(null)).toBeNull();
  expect(parseOmarchyTheme("not json")).toBeNull();
  expect(parseOmarchyTheme(JSON.stringify({ colors: 42 }))).toBeNull();
});
