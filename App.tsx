import { appInfo, effect, Image, mount, platform, Text, token, View } from "nsh";
import { promptForUpdate, shellInfo } from "nsh/updater";
import { Input } from "nsh/base";
import { Application, currentWindow, titleBar, Tray } from "nsh/desktop";
import cat from "./assets/sleeping-cat.webp";
import menuCat from "./assets/menu-cat.svg";
import { sidebarIcons } from "./src/sidebar-icons";
import { startSelectionLookup } from "./src/selection-lookup";
import { sentence } from "./src/copy";
import { EntryView } from "./src/entry-view";
import { LibraryPage } from "./src/library-pages";
import { createDictionaryState, type DictionaryState, type Label } from "./src/state";
import { Button, Note } from "./src/ui";

type ScreenProps = { state: DictionaryState; label: Label };

/**
 * The height of the title bar the app draws: the window's own, or this when no window
 * reports one (headless runs). It matches `titleBar.height` in nsh.json, the window inset
 * the platform's controls sit in; it is a window measurement, not layout spacing.
 */
const barFallback = 56;

const navigation = [
  { page: "search", icon: "search", name: "navSearch" },
  { page: "history", icon: "clock", name: "navHistory" },
  { page: "favorites", icon: "bookmark", name: "navFavorites" },
  { page: "settings", icon: "settings", name: "navSettings" },
] as const;

/** The permanent navigation: the word, the reader's own collections, and the mascot at rest. */
function Sidebar(props: ScreenProps) {
  const { state, label: t } = props;
  const bar = titleBar();
  return <View testID="sidebar" class="w-44 shrink-0 justify-between border-r pb-4"
    style={{ backgroundColor: token("sidebar"), borderColor: token("sidebar-border") }}>
    <View class="gap-5">
      <View desktop={{ windowDrag: true }} style={{ height: bar.height || barFallback, backgroundColor: token("sidebar") }} />
      <View class="gap-5 px-3">
        <View testID="sidebar-brand" class="flex-row items-center gap-2.5 px-2">
          <Image src={sidebarIcons[state.data().sidebarIcon]} accessible={false} style={{ width: 44, height: 44 }} />
          <Text role="header" class="text-xl font-bold tracking-tight" style={{ color: token("foreground") }}>Cozydict</Text>
        </View>
        <View class="gap-1">
          {navigation.map((item) => <Button testID={`nav-${item.page}`} variant="nav"
            label={t(item.name)} icon={item.icon}
            selected={state.page() === item.page} onPress={() => state.navigate(item.page)} />)}
        </View>
      </View>
    </View>
    <View class="items-center gap-2 px-3">
      <Image src={cat} accessible={false} style={{ width: 160, height: 109 }} />
      <Text class="w-full text-center text-xs" style={{ color: token("sidebar-foreground") }}>{"Better Words,\nA Brighter You"}</Text>
    </View>
  </View>;
}

/** The toolbar: the app's whole search, open on every page. */
function Toolbar(props: ScreenProps) {
  const { state, label: t } = props;
  const submit = () => void state.openWord(state.input());
  const bar = titleBar();
  return <View class="shrink-0 border-b" style={{ borderColor: token("border") }}>
    <View
      desktop={{ windowDrag: true }}
      class="flex-row items-center px-6 lg:px-8"
      style={{
        backgroundColor: token("background"),
        minHeight: bar.height || barFallback,
        // Windows and GTK draw their window buttons at this end of the bar.
        paddingRight: bar.right > 0 ? bar.right + 24 : undefined
      }}
    >
      <View
        desktop={{ windowDrag: false }}
        class="max-w-sm min-h-8 min-w-0 flex-1 flex-row items-center gap-1 rounded-(--radius-field) px-3"
        style={{ backgroundColor: token("muted") }}
        focusWithinStyle={{ outlineWidth: 2, outlineColor: token("ring"), outlineOffset: 0, borderRadius: token("radius-field") }}>
        <Input testID="search-input" accessibilityLabel={t("searchLabel")}
          class="h-7 min-w-0 flex-1 text-base"
          style={{ color: token("foreground"), backgroundColor: token("muted") }}
          focusVisibleStyle={{ outlineWidth: 0 }}
          value={state.input()} placeholder={t("searchPlaceholder")}
          autoCapitalize="none" autoCorrect={false} maxLength={128} submitBehavior="submit"
          onChange={({ value }) => state.changeInput(value)} onSubmit={({ text }) => void state.openWord(text)}
          onKeyDown={({ key }) => { if (key === "Escape") state.clearSuggestions(); }} />
        {Boolean(state.input()) && <Button label={t("clearSearch")} icon="close" iconOnly
          variant="plain" size="sm" testID="clear-search" onPress={() => state.changeInput("")} />}
        <Button label={t("submitSearch")} icon="search" iconOnly variant="plain" size="sm"
          testID="submit-search" disabled={!state.input().trim()} onPress={submit} />
      </View>
      <View desktop={{ windowDrag: false }} class="ml-2 flex-row items-center gap-1">
        <Button label={t("goBack")} icon="back" iconOnly variant="plain" size="sm"
          testID="history-back" disabled={!state.canGoBack()} onPress={state.goBack} />
        <Button label={t("goForward")} icon="arrow" iconOnly variant="plain" size="sm"
          testID="history-forward" disabled={!state.canGoForward()} onPress={state.goForward} />
      </View>
    </View>
    {state.suggestions().length > 0 && <View class="max-w-3xl flex-row flex-wrap gap-1.5 px-6 pb-3 lg:px-8" testID="suggestions">
      {state.suggestions().map((word) => <Button label={word} variant="chip" onPress={() => void state.openWord(word)} />)}
    </View>}
  </View>;
}

function SearchScreen(props: ScreenProps) {
  const { state, label: t } = props;
  return <>
    {!state.loading() && state.entry() && <EntryView {...props} entry={state.entry()!} />}
    {(state.loading() || !state.entry()) && <View class="mx-auto w-full max-w-3xl gap-3 px-6 py-8">
      <Note warning={state.failed()} text={state.loading()
        ? t("loadingDictionary")
        : state.failed()
          ? t("loadFailed")
          : sentence("notFound", state.term(), state.language())} />
      {state.failed() && <Button label={t("retry")} variant="secondary" class="self-start"
        onPress={() => void state.openWord(state.term())} />}
    </View>}
  </>;
}

function App() {
  const state = createDictionaryState();
  const label = state.label;
  if (!appInfo().development && shellInfo().version != null) {
    let checked = false;
    effect(() => {
      if (!checked && state.preferencesReady()) {
        checked = true;
        void promptForUpdate({ quiet: true, locale: state.language() === "hant" ? "zh-TW" : state.language() });
      }
    });
  }
  if (platform.os === "macos") {
    startSelectionLookup(state);
    const window = currentWindow();
    const show = () => { window.show(); window.focus(); };
    window.on("closePress", () => {
      if (state.preferencesReady() && state.data().showMenuBarIcon) window.hide();
    });
    Application.on("reopen", show);
    effect(() => {
      const enabled = state.preferencesReady() && state.data().showMenuBarIcon;
      window.set({ closeOnPress: !enabled });
      Tray.set(enabled ? {
        icon: menuCat,
        tooltip: "Cozydict",
        menu: [
          { label: "Open Cozydict", onSelect: show },
          { label: "Settings", onSelect: () => { state.navigate("settings"); show(); } },
          { label: "Quit", onSelect: () => Application.quit() },
        ],
      } : null);
    });
  }
  return <View class="flex-1 flex-row" style={{ backgroundColor: token("background") }}>
    <Sidebar state={state} label={label} />
    <View class="min-h-0 min-w-0 flex-1">
      {state.storageError() && <View class="border-b px-6 py-2" style={{ borderColor: token("border") }}>
        <Note warning text={label("storageError")} />
      </View>}
      <Toolbar state={state} label={label} />
      {state.page() === "search"
        ? <SearchScreen state={state} label={label} />
        : <LibraryPage state={state} label={label} />}
    </View>
  </View>;
}

mount(App);
