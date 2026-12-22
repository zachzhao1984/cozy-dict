import { DockIcon, Omarchy } from "cozydict-native";
import { batch, computed, effect, setColorScheme, setTheme, signal } from "nsh";
import baseTheme from "../theme.json";
import { text, type InterfaceLanguage, type TextKey } from "./copy";
import { containsHan, lookup, normalize, pronounce, reverseLookup, search, type Accent, type Entry, type RelatedEntry, type Variant } from "./dictionary";
import { omarchyCssVars, parseOmarchyTheme, type OmarchyPalette } from "./omarchy-theme";
import { defaults, readUserData, saveUserData, toggleSavedEntry, type Appearance, type SelectionModifier, type UserData } from "./user-data";
import type { SidebarIcon } from "./sidebar-icons";

export type Page = "search" | "history" | "favorites" | "settings";

export function createDictionaryState() {
  const page = signal<Page>("search");
  const input = signal("");
  const term = signal("");
  const suggestions = signal<string[]>([]);
  const entries = signal<Entry[]>([]);
  const reverseResults = signal<RelatedEntry[]>([]);
  const selected = signal(0);
  const selectedPart = signal(0);
  const visits = signal<{ query: string; entryId?: string }[]>([]);
  const visitIndex = signal(-1);
  const loading = signal(true);
  const canGoBack = computed(() => !loading() && visitIndex() > 0);
  const canGoForward = computed(() => !loading() && visitIndex() >= 0 && visitIndex() < visits().length - 1);
  const failed = signal(false);
  const data = signal(defaults);
  const storageError = signal(false);
  const selectionTrusted = signal(false);
  const preferencesReady = signal(false);
  const omarchyAvailable = signal(false);
  const omarchyPalette = signal<OmarchyPalette | null>(null);
  const speaking = signal<Accent | null>(null);
  const speechError = signal(false);
  const entry = computed(() => entries()[selected()] ?? null);
  const variant = computed(() => data().variant);
  const language = computed(() => data().interfaceLanguage);
  const theme = computed(() => data().theme);
  const label = (key: TextKey) => text(key, language());
  let lookupVersion = 0;
  let suggestionVersion = 0;
  let suggestionTimer: ReturnType<typeof setTimeout> | undefined;
  let omarchyLoaded = "";
  let omarchyReading = false;

  function baseThemeFor(font: string) {
    return font ? { cssVars: { ...baseTheme.cssVars, theme: { ...baseTheme.cssVars.theme, "font-sans": font } } } : null;
  }

  function applyDockIcon(icon: SidebarIcon) {
    void DockIcon.set(icon).catch((error) => console.warn("Unable to update Dock icon", error));
  }

  async function refreshOmarchy() {
    if (omarchyReading) return;
    omarchyReading = true;
    try {
      const raw = await Omarchy.theme();
      if (!raw || raw === omarchyLoaded) return;
      const palette = parseOmarchyTheme(raw);
      if (!palette) return;
      omarchyLoaded = raw;
      omarchyPalette.set(palette);
      if (data().theme === "omarchy") applyAppearance();
    } catch (error) {
      console.warn("Unable to read Omarchy theme", error);
    } finally {
      omarchyReading = false;
    }
  }

  function applyAppearance() {
    const appearance = data().theme;
    const font = data().interfaceFont;
    const palette = omarchyPalette();
    if (appearance === "omarchy") {
      void Omarchy.setTranslucent(true).catch((error) => console.warn("Unable to make Omarchy windows translucent", error));
      if (palette) {
        setColorScheme(palette.mode);
        setTheme({ cssVars: omarchyCssVars(palette, baseTheme.cssVars, font) });
      } else {
        setColorScheme("system");
        setTheme(baseThemeFor(font));
      }
    } else {
      void Omarchy.setTranslucent(false).catch((error) => console.warn("Unable to restore window opacity", error));
      setColorScheme(appearance);
      setTheme(baseThemeFor(font));
    }
  }

  effect(() => {
    if (data().theme !== "omarchy" || !omarchyAvailable()) return;
    void refreshOmarchy();
    const timer = setInterval(() => void refreshOmarchy(), 600);
    return () => clearInterval(timer);
  });

  const ready = Promise.all([
    (async () => {
      try { return Boolean(await Omarchy.available()); }
      catch (error) { console.warn("Unable to check Omarchy", error); return false; }
    })(),
    readUserData(),
  ]).then(([available, stored]) => {
    omarchyAvailable.set(available);
    const theme = stored.theme === "omarchy" && !available ? "system" : stored.theme;
    data.set({ ...stored, theme });
    applyAppearance();
    applyDockIcon(stored.sidebarIcon);
  }).catch((error) => {
    console.warn(error);
    storageError.set(true);
  }).finally(() => preferencesReady.set(true));

  async function changeData(change: (current: UserData) => UserData) {
    await ready;
    const before = data();
    const next = change(before);
    data.set(next);
    if (next.theme !== before.theme || next.interfaceFont !== before.interfaceFont) applyAppearance();
    try {
      await saveUserData(next);
      storageError.set(false);
    } catch (error) {
      console.warn(error);
      storageError.set(true);
    }
  }

  function clearSuggestions() {
    ++suggestionVersion;
    clearTimeout(suggestionTimer);
    suggestions.set([]);
  }

  function changeInput(value: string) {
    input.set(value);
    clearSuggestions();
    const key = normalize(value);
    if (!key || containsHan(key)) return;
    const version = suggestionVersion;
    suggestionTimer = setTimeout(async () => {
      try {
        const matches = await search(key);
        if (version === suggestionVersion) suggestions.set(matches);
      } catch (error) {
        console.warn(error);
      }
    }, 100);
  }

  function recordHistory(value: string) {
    const key = normalize(value);
    if (!key) return;
    void changeData((current) => ({
      ...current,
      history: [key, ...current.history.filter((word) => word !== key)].slice(0, 100),
    }));
  }

  async function openWord(value: string, entryId?: string, preview = false, navigationIndex?: number) {
    const key = normalize(value);
    if (!key) return;
    const reverse = containsHan(key);
    const version = ++lookupVersion;
    batch(() => {
      clearSuggestions();
      if (!preview) input.set(value.trim());
      term.set(key);
      page.set("search");
      loading.set(true);
      failed.set(false);
      speechError.set(false);
    });
    try {
      const matches = reverse ? [] : await lookup(key);
      const reversed = reverse ? await reverseLookup(key) : [];
      if (version !== lookupVersion) return;
      batch(() => {
        entries.set(matches);
        reverseResults.set(reversed);
        selectEntry(Math.max(0, matches.findIndex(({ id }) => id === entryId)), false);
        if (navigationIndex !== undefined) {
          visitIndex.set(navigationIndex);
        } else {
          const visit = { query: key, entryId: matches[selected()]?.id };
          const current = visits()[visitIndex()];
          if (!current || current.query !== visit.query || current.entryId !== visit.entryId) {
            const next = [...visits().slice(0, visitIndex() + 1), visit];
            visits.set(next);
            visitIndex.set(next.length - 1);
          }
        }
        loading.set(false);
      });
      if (!preview && navigationIndex === undefined && (matches.length > 0 || reversed.length > 0)) {
        recordHistory(key);
      } else if (!reverse && matches.length === 0 && normalize(input()) === key) {
        changeInput(input());
      }
    } catch (error) {
      console.warn(error);
      if (version !== lookupVersion) return;
      batch(() => {
        entries.set([]);
        reverseResults.set([]);
        failed.set(true);
        loading.set(false);
      });
    }
  }

  function selectEntry(index: number, updateVisit = true) {
    batch(() => {
      selected.set(index);
      selectedPart.set(0);
      speechError.set(false);
      const current = visits()[visitIndex()];
      const nextEntry = entries()[index];
      if (updateVisit && current && nextEntry) {
        visits.set(visits().map((visit, i) => i === visitIndex() ? { ...visit, entryId: nextEntry.id } : visit));
      }
    });
  }

  function moveVisit(offset: number) {
    const target = visitIndex() + offset;
    const visit = visits()[target];
    if (!visit || loading()) return;
    void openWord(visit.query, visit.entryId, false, target);
  }

  function navigate(destination: Page) {
    clearSuggestions();
    page.set(destination);
  }

  function toggleFavorite() {
    const currentEntry = entry();
    if (!currentEntry) return;
    const query = term();
    void changeData((current) => ({
      ...current,
      favorites: toggleSavedEntry(current.favorites, currentEntry, query),
    }));
  }

  async function speak(text: string, accent: Accent) {
    if (speaking()) return;
    const version = lookupVersion;
    batch(() => {
      speechError.set(false);
      speaking.set(accent);
    });
    try {
      await pronounce(text, accent);
    } catch (error) {
      console.warn(error);
      if (version === lookupVersion) speechError.set(true);
    } finally {
      speaking.set(null);
    }
  }

  void openWord("record", undefined, true);

  return {
    page, navigate, input, changeInput, clearSuggestions, suggestions, openWord,
    canGoBack, canGoForward, goBack: () => moveVisit(-1), goForward: () => moveVisit(1),
    term, entries, reverseResults, selected, selectEntry, selectedPart, entry, loading, failed, variant, data, storageError, preferencesReady, selectionTrusted,
    speaking, speechError, speak, toggleFavorite, language, label, theme, omarchyAvailable,
    setInterfaceFont: (font: string) => void changeData((current) => {
      const interfaceFont = font.trim();
      return { ...current, interfaceFont };
    }),
    setReadingFont: (readingFont: string) => void changeData((current) => ({ ...current, readingFont: readingFont.trim() })),
    setMascotAnimation: (mascotAnimation: boolean) => void changeData((current) => ({ ...current, mascotAnimation })),
    setSelectionModifier: (modifier: SelectionModifier) => void changeData((current) => ({ ...current, selectionModifier: modifier })),
    recordHistory,
    setSelectionLookup: (selectionLookup: boolean) => void changeData((current) => ({ ...current, selectionLookup })),
    setMenuBarIcon: (showMenuBarIcon: boolean) => void changeData((current) => ({ ...current, showMenuBarIcon })),
    setSidebarIcon: (sidebarIcon: SidebarIcon) => void changeData((current) => {
      applyDockIcon(sidebarIcon);
      return { ...current, sidebarIcon };
    }),
    setVariant: (variant: Variant) => void changeData((current) => ({ ...current, variant })),
    setLanguage: (interfaceLanguage: InterfaceLanguage) => void changeData((current) => ({ ...current, interfaceLanguage })),
    setTheme: (next: Appearance) => {
      if (next === "omarchy" && !omarchyAvailable()) return;
      void changeData((current) => ({ ...current, theme: next }));
    },
  };
}

export type DictionaryState = ReturnType<typeof createDictionaryState>;
export type Label = (key: TextKey) => string;
