import { Image, mount, Text, token, View } from "nsh";
import { Input } from "nsh/base";
import { titleBar } from "nsh/desktop";
import cat from "./assets/sleeping-cat.webp";
import { sentence } from "./src/copy";
import { EntryView } from "./src/entry-view";
import { LibraryPage } from "./src/library-pages";
import { createDictionaryState, type DictionaryState, type Label } from "./src/state";
import { Button, Icon, Note } from "./src/ui";

type ScreenProps = { state: DictionaryState; label: Label };

/**
 * The height of the title bar the app draws: the window's own, or this when no window
 * reports one (headless runs). It matches `titleBar.height` in nsh.json, the window inset
 * the platform's controls sit in; it is a window measurement, not layout spacing.
 */
const barFallback = 52;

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
          <View class="size-9 items-center justify-center rounded-lg" style={{ backgroundColor: token("sidebar-primary") }}>
            <Icon name="book" color="sidebar-primary-foreground" size={19} />
          </View>
          <Text role="header" class="text-xl font-bold tracking-tight" style={{ color: token("foreground") }}>Lexicon</Text>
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
      <View class="w-full border-t pt-3" style={{ borderColor: token("sidebar-border") }}>
        <Text class="text-center text-xs" style={{ color: token("sidebar-foreground") }}>{t("offlineDictionary")}</Text>
      </View>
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
      <View class="max-w-3xl min-w-0 flex-1 flex-row items-center gap-2">
        <View class="min-h-9 min-w-0 flex-1 flex-row items-center gap-2 rounded-(--radius) px-3"
          style={{ backgroundColor: token("muted") }}
          focusWithinStyle={{ outlineWidth: 2, outlineColor: token("ring"), outlineOffset: 2, borderRadius: token("radius") }}>
          <Icon name="search" color="muted-foreground" size={18} />
          <Input testID="search-input" accessibilityLabel={t("searchLabel")}
            class="h-9 min-w-0 flex-1 text-base" style={{ color: token("foreground") }}
            focusVisibleStyle={{ outlineWidth: 0 }}
            value={state.input()} placeholder={t("searchPlaceholder")}
            autoCapitalize="none" autoCorrect={false} maxLength={128} submitBehavior="submit"
            onChange={({ value }) => state.changeInput(value)} onSubmit={({ text }) => void state.openWord(text)}
            onKeyDown={({ key }) => { if (key === "Escape") state.clearSuggestions(); }} />
          {Boolean(state.input()) && <Button label={t("clearSearch")} icon="close" iconOnly
            class="-mr-1" testID="clear-search" onPress={() => state.changeInput("")} />}
        </View>
        <Button variant="primary" label={t("submitSearch")} testID="submit-search"
          disabled={!state.input().trim()} onPress={submit} />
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
