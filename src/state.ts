import { DesktopSupport, DockIcon } from "cozydict-native";
import { batch, computed, setColorScheme, setTheme, signal } from "nsh";
import { Omarchy as OmarchyTheme } from "nsh-omarchy";
import baseTheme from "../theme.json";
import { text, type InterfaceLanguage, type TextKey } from "./copy";
import { containsHan, lookup, normalize, pronounce, pronounceExample, reverseLookup, search, type Accent, type Entry, type RelatedEntry, type Variant } from "./dictionary";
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
  const backgroundTransparency = signal(0);
  const omarchyAvailable = signal(false);
  const speaking = signal<Accent | null>(null);
  const speechError = signal(false);
  const exampleSpeaking = signal<string | null>(null);
  const exampleSpeechError = signal<string | null>(null);
  const entry = computed(() => entries()[selected()] ?? null);
  const variant = computed(() => data().variant);
  const language = computed(() => data().interfaceLanguage);
  const theme = computed(() => data().theme);
  const label = (key: TextKey) => text(key, language());
  let lookupVersion = 0;
  let suggestionVersion = 0;
  let suggestionTimer: ReturnType<typeof setTimeout> | undefined;
  let followingOmarchy = false;

  function baseThemeFor(font: string) {
    return font ? { cssVars: { ...baseTheme.cssVars, theme: { ...baseTheme.cssVars.theme, "font-sans": font } } } : null;
  }

  function applyDockIcon(icon: SidebarIcon) {
    void DockIcon.set(icon).catch((error) => console.warn("Unable to update Dock icon", error));
  }

  function applyAppearance() {
    const appearance = data().theme;
    const font = data().interfaceFont;
    if (appearance === "omarchy" && omarchyAvailable()) {
      if (!followingOmarchy) {
        OmarchyTheme.followSystem();
        followingOmarchy = true;
      }
      return;
    }
    if (followingOmarchy) {
      OmarchyTheme.stopFollowing();
      followingOmarchy = false;
    }
    setColorScheme(appearance === "omarchy" ? "system" : appearance);
    setTheme(baseThemeFor(font));
  }

  const ready = Promise.all([
    (async () => {
      try { return Boolean(await DesktopSupport.omarchyAvailable()); }
      catch (error) { console.warn("Unable to check Omarchy", error); return false; }
    })(),
    readUserData(),
  ]).then(([available, stored]) => {
    omarchyAvailable.set(available);
    const theme = stored.theme === "omarchy" && !available ? "system" : stored.theme;
    data.set({ ...stored, theme });
    backgroundTransparency.set(stored.backgroundTransparency);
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
      exampleSpeechError.set(null);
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
      exampleSpeechError.set(null);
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

  function toggleFavoriteEntry(currentEntry: Entry, query: string) {
    void changeData((current) => ({
      ...current,
      favorites: toggleSavedEntry(current.favorites, currentEntry, query),
    }));
  }

  function toggleFavorite() {
    const currentEntry = entry();
    if (currentEntry) toggleFavoriteEntry(currentEntry, term());
  }

  function removeHistory(word: string) {
    void changeData((current) => ({
      ...current,
      history: current.history.filter((item) => item !== word),
    }));
  }

  function removeFavorite(id: string) {
    void changeData((current) => ({
      ...current,
      favorites: current.favorites.filter((entry) => entry.id !== id),
    }));
  }

  async function speak(text: string, accent: Accent) {
    if (speaking() || exampleSpeaking()) return;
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

  async function speakExample(text: string) {
    if (speaking() || exampleSpeaking()) return;
    const version = lookupVersion;
    batch(() => {
      exampleSpeechError.set(null);
      exampleSpeaking.set(text);
    });
    try {
      await pronounceExample(text);
    } catch (error) {
      console.warn("Unable to play example", error);
      if (version === lookupVersion) exampleSpeechError.set(text);
    } finally {
      exampleSpeaking.set(null);
    }
  }

  void openWord("record", undefined, true);

  return {
    page, navigate, input, changeInput, clearSuggestions, suggestions, openWord,
    canGoBack, canGoForward, goBack: () => moveVisit(-1), goForward: () => moveVisit(1),
    term, entries, reverseResults, selected, selectEntry, selectedPart, entry, loading, failed, variant, data, storageError, preferencesReady, selectionTrusted,
    speaking, speechError, speak, exampleSpeaking, exampleSpeechError, speakExample, toggleFavorite, toggleFavoriteEntry, removeFavorite, language, label, theme, omarchyAvailable,
    backgroundTransparency,
    previewBackgroundTransparency: (value: number) => backgroundTransparency.set(value),
    saveBackgroundTransparency: (value: number) => void changeData((current) => ({ ...current, backgroundTransparency: value })),
    setInterfaceFont: (font: string) => void changeData((current) => {
      const interfaceFont = font.trim();
      return { ...current, interfaceFont };
    }),
    setReadingFont: (readingFont: string) => void changeData((current) => ({ ...current, readingFont: readingFont.trim() })),
    setMascotAnimation: (mascotAnimation: boolean) => void changeData((current) => ({ ...current, mascotAnimation })),
    setSelectionModifier: (modifier: SelectionModifier) => void changeData((current) => ({ ...current, selectionModifier: modifier })),
    recordHistory, removeHistory,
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
