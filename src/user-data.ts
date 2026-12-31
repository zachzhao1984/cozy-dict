import { Storage } from "nsh";
import type { InterfaceLanguage } from "./copy";
import type { Entry, Variant } from "./dictionary";
import { isSidebarIcon, type SidebarIcon } from "./sidebar-icons";

const storageKey = "lexicon.user.v2";
const legacyStorageKey = "lexicon.user.v1";

/** The appearance the app shows: the system's, one the reader fixed, or Omarchy's live theme. */
export type Appearance = "light" | "dark" | "system" | "omarchy";
export type SelectionModifier = "alt" | "control";

export interface SavedEntry {
  id: string;
  word: string;
  query: string;
}

export interface UserData {
  /** The language of definitions, examples and their translations. */
  variant: Variant;
  /** The language of the app's own labels and controls. */
  interfaceLanguage: InterfaceLanguage;
  theme: Appearance;
  backgroundTransparency: number;
  sidebarIcon: SidebarIcon;
  showMenuBarIcon: boolean;
  mascotAnimation: boolean;
  selectionLookup: boolean;
  selectionModifier: SelectionModifier;
  interfaceFont: string;
  readingFont: string;
  history: string[];
  favorites: SavedEntry[];
}

export const defaults: UserData = {
  variant: "simplified",
  interfaceLanguage: "zh",
  theme: "system",
  backgroundTransparency: 0,
  sidebarIcon: "cozydict",
  showMenuBarIcon: true,
  mascotAnimation: true,
  selectionLookup: false,
  selectionModifier: "alt",
  interfaceFont: "",
  readingFont: "",
  history: [],
  favorites: [],
};

const interfaceLanguages: InterfaceLanguage[] = ["en", "zh", "hant"];
const appearances: Appearance[] = ["light", "dark", "system", "omarchy"];

export async function readUserData(): Promise<UserData> {
  const stored = (await Storage.getItem(storageKey)) ?? (await Storage.getItem(legacyStorageKey));
  if (!stored) return defaults;

  const data = JSON.parse(stored);
  const variant = data.variant === "traditional" ? "traditional" : defaults.variant;
  // Before the interface had its own language, it followed the definitions' one.
  const followedVariant = variant === "traditional" ? "hant" : defaults.interfaceLanguage;
  return {
    variant,
    interfaceLanguage: interfaceLanguages.includes(data.interfaceLanguage) ? data.interfaceLanguage : followedVariant,
    theme: appearances.includes(data.theme) ? data.theme : defaults.theme,
    backgroundTransparency: typeof data.backgroundTransparency === "number" && Number.isFinite(data.backgroundTransparency)
      ? Math.max(0, Math.min(70, Math.round(data.backgroundTransparency / 5) * 5)) : defaults.backgroundTransparency,
    sidebarIcon: isSidebarIcon(data.sidebarIcon) ? data.sidebarIcon : defaults.sidebarIcon,
    showMenuBarIcon: typeof data.showMenuBarIcon === "boolean" ? data.showMenuBarIcon : defaults.showMenuBarIcon,
    mascotAnimation: typeof data.mascotAnimation === "boolean" ? data.mascotAnimation : defaults.mascotAnimation,
    selectionLookup: typeof data.selectionLookup === "boolean" ? data.selectionLookup : defaults.selectionLookup,
    selectionModifier: data.selectionModifier === "control" ? "control" : "alt",
    interfaceFont: typeof data.interfaceFont === "string" ? data.interfaceFont.slice(0, 128).trim() : "",
    readingFont: typeof data.readingFont === "string" ? data.readingFont.slice(0, 128).trim() : "",
    history: Array.isArray(data.history) ? data.history : defaults.history,
    favorites: Array.isArray(data.favorites) ? data.favorites : defaults.favorites,
  };
}

export function saveUserData(data: UserData): Promise<void> {
  return Storage.setItem(storageKey, JSON.stringify(data));
}

export function toggleSavedEntry(entries: SavedEntry[], entry: Entry, query: string): SavedEntry[] {
  return entries.some(({ id }) => id === entry.id)
    ? entries.filter(({ id }) => id !== entry.id)
    : [{ id: entry.id, word: entry.word, query }, ...entries];
}
