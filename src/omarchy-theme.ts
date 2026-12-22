/** Parses Omarchy's colors.toml into the app's design tokens. */

export type OmarchyMode = "light" | "dark";

export interface OmarchyPalette {
  name: string;
  mode: OmarchyMode;
  tokens: Record<string, string>;
}

interface RawTheme {
  name?: unknown;
  lightMode?: unknown;
  colors?: unknown;
}

const fallback = {
  accent: "#FFD60A",
  background: "#0e0e10",
  foreground: "#e6e6e9",
  selection: "#3a3a40",
  muted: "#5c5c66",
  red: "#f7768e",
  green: "#9ece6a",
  yellow: "#e0af68",
  orange: "#ff9e64",
  blue: "#7aa2f7",
  magenta: "#bb9af7",
  cyan: "#7dcfff",
};

type Rgb = [number, number, number];

function toRgb(hex: string): Rgb {
  const value = hex.length === 4
    ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`
    : hex;
  const n = Number.parseInt(value.slice(1, 7), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex([r, g, b]: Rgb): string {
  return `#${[r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("")}`;
}

export function mix(a: string, b: string, amount: number): string {
  const [ar, ag, ab] = toRgb(a);
  const [br, bg, bb] = toRgb(b);
  return toHex([
    ar + (br - ar) * amount,
    ag + (bg - ag) * amount,
    ab + (bb - ab) * amount,
  ]);
}

function luminance(hex: string): number {
  const linear = (value: number) => {
    const v = value / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = toRgb(hex);
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

function readableOn(background: string): string {
  return luminance(background) > 0.179 ? "#000000" : "#ffffff";
}

function readColors(text: string): { colors: Record<string, string>; modes: Record<string, string> } {
  const colors: Record<string, string> = {};
  const modes: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*([a-z0-9_]+)\s*=\s*["']?(#[0-9a-fA-F]{6}|light|dark)["']?\s*(?:#.*)?$/i.exec(line);
    if (!match) continue;
    const [, key, value] = match;
    if (value.startsWith("#")) colors[key.toLowerCase()] = value.toLowerCase();
    else modes[key.toLowerCase()] = value.toLowerCase();
  }
  return { colors, modes };
}

/** Parses the JSON returned by the native Omarchy module; `null` on invalid input. */
export function parseOmarchyTheme(raw: string | null | undefined): OmarchyPalette | null {
  if (!raw) return null;
  let parsed: RawTheme;
  try {
    parsed = JSON.parse(raw) as RawTheme;
  } catch {
    return null;
  }
  if (typeof parsed.colors !== "string") return null;
  const { colors, modes } = readColors(parsed.colors);
  const pick = (...names: string[]): string | undefined => {
    for (const name of names) if (colors[name]) return colors[name];
    return undefined;
  };

  const background = pick("background", "bg", "color0") ?? fallback.background;
  const foreground = pick("foreground", "fg", "color7") ?? fallback.foreground;
  const darkBackground = pick("dark_background", "dark_bg") ?? mix(background, "#000000", 0.25);
  const darkerBackground = pick("darker_background", "darker_bg") ?? mix(background, "#000000", 0.5);
  const lighterBackground = pick("lighter_background", "lighter_bg") ?? background;
  const mutedColor = pick("muted", "color8", "dark_foreground") ?? fallback.muted;
  const selection = pick("selection", "selection_background", "color8", "color0", "background") ?? fallback.selection;
  const accent = pick("accent", "color4", "blue") ?? fallback.accent;
  const red = pick("red", "color1") ?? fallback.red;
  const green = pick("green", "color2") ?? fallback.green;
  const yellow = pick("yellow", "color3") ?? fallback.yellow;
  const blue = pick("blue", "color4") ?? fallback.blue;
  const magenta = pick("magenta", "color5", "purple") ?? fallback.magenta;
  const cyan = pick("cyan", "color6") ?? fallback.cyan;
  const orange = pick("orange", "yellow") ?? yellow;
  const brightRed = pick("bright_red", "color9") ?? mix(red, "#ffffff", 0.2);
  const brightGreen = pick("bright_green", "color10") ?? mix(green, "#ffffff", 0.2);
  const brightYellow = pick("bright_yellow", "color11") ?? mix(yellow, "#ffffff", 0.2);
  const brightBlue = pick("bright_blue", "color12") ?? mix(blue, "#ffffff", 0.2);
  const brightMagenta = pick("bright_magenta", "color13", "bright_purple") ?? mix(magenta, "#ffffff", 0.2);
  const brightCyan = pick("bright_cyan", "color14") ?? mix(cyan, "#ffffff", 0.2);

  const explicitMode = modes.mode ?? modes.theme_type;
  const backgroundSum = toRgb(background).reduce((sum, value) => sum + value, 0);
  const mode: OmarchyMode = explicitMode === "light" || explicitMode === "dark"
    ? explicitMode
    : parsed.lightMode === true || backgroundSum > 382
      ? "light"
      : "dark";
  const light = mode === "light";

  const card = light
    ? mix(background, "#ffffff", 0.55)
    : lighterBackground !== background ? lighterBackground : mix(background, foreground, 0.06);
  const sidebar = darkBackground;
  const border = mix(background, selection, 0.7);
  const sidebarBorder = mix(sidebar, selection, 0.65);
  const muted = mix(background, selection, 0.42);
  const secondary = mix(background, selection, 0.58);
  const washHover = mix(background, selection, 0.62);
  const railHover = mix(sidebar, selection, 0.55);
  const primary = accent;
  const primaryForeground = readableOn(primary);
  const primaryHover = mix(primary, light ? "#000000" : "#ffffff", 0.14);
  const primaryActive = mix(primary, light ? "#000000" : "#ffffff", 0.26);
  const mutedForeground = mix(mutedColor, foreground, light ? 0.62 : 0.32);
  const sidebarForeground = mix(foreground, sidebar, light ? 0.35 : 0.28);
  const accentBackground = mix(background, accent, light ? 0.16 : 0.18);
  const sidebarAccent = mix(sidebar, accent, light ? 0.18 : 0.22);
  const badge = (color: string) => ({
    bg: mix(background, color, light ? 0.16 : 0.22),
    fg: mix(color, foreground, light ? 0.6 : 0.25),
  });
  const level = badge(brightBlue);
  const zk = badge(brightGreen);
  const gk = badge(brightYellow);
  const cet4 = badge(brightMagenta);
  const cet6 = badge(brightRed);
  const ky = badge(brightCyan);

  const tokens: Record<string, string> = {
    background,
    foreground,
    card,
    "card-foreground": foreground,
    popover: card,
    "popover-foreground": foreground,
    primary,
    "primary-foreground": primaryForeground,
    "primary-hover": primaryHover,
    "primary-active": primaryActive,
    secondary,
    "secondary-foreground": foreground,
    muted,
    "muted-foreground": mutedForeground,
    accent: accentBackground,
    "accent-foreground": foreground,
    favorite: brightRed,
    destructive: red,
    border,
    input: border,
    ring: primary,
    sidebar,
    "sidebar-foreground": sidebarForeground,
    "sidebar-primary": primary,
    "sidebar-primary-foreground": primaryForeground,
    "sidebar-accent": sidebarAccent,
    "sidebar-accent-foreground": primary,
    "sidebar-border": sidebarBorder,
    "sidebar-ring": primary,
    "wash-hover": washHover,
    "rail-hover": railHover,
    "label-level-bg": level.bg,
    "label-level-fg": level.fg,
    "label-zk-bg": zk.bg,
    "label-zk-fg": zk.fg,
    "label-gk-bg": gk.bg,
    "label-gk-fg": gk.fg,
    "label-cet4-bg": cet4.bg,
    "label-cet4-fg": cet4.fg,
    "label-cet6-bg": cet6.bg,
    "label-cet6-fg": cet6.fg,
    "label-ky-bg": ky.bg,
    "label-ky-fg": ky.fg,
  };
  void darkerBackground; // reserved by Omarchy for the deepest shade.
  return {
    name: typeof parsed.name === "string" ? parsed.name : "",
    mode,
    tokens,
  };
}

export function omarchyCssVars(
  palette: OmarchyPalette,
  baseCssVars: { theme?: Record<string, string | number>; light?: Record<string, string | number>; dark?: Record<string, string | number> },
  interfaceFont: string,
) {
  const tokens = palette.tokens;
  return {
    ...baseCssVars,
    theme: {
      ...(baseCssVars.theme ?? {}),
      ...(interfaceFont ? { "font-sans": interfaceFont } : {}),
    },
    light: tokens,
    dark: tokens,
  };
}
