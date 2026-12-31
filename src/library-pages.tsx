import { CommandLine, Fonts, Selection } from "cozydict-native";
import cliAsset from "../assets/cozydict-cli.bin?url";
import { appInfo, computed, createMotion, effect, linkedSignal, List, openUrl, platform, Scroll, signal, Text, token, untracked, View } from "nsh";
import { Input } from "nsh/base";
import { Application, currentWindow } from "nsh/desktop";
import { sentence } from "./copy";
import { shellInfo } from "nsh/updater";
import type { Updater } from "./updater";
import type { JSX } from "nsh/jsx-runtime";
import type { DictionaryState, Label } from "./state";
import { Button, FontPicker, HistoryRow, Icon, IconChoice, Note, Rule, Section, Segment, Segmented, Slider, Switch, TabBar, TabItem } from "./ui";
import { EntryView } from "./entry-view";
import { UpdateSettings } from "./update-settings";
import { lookup, translate, type Entry, type Variant } from "./dictionary";

type PageProps = { state: DictionaryState; label: Label; updater: Updater };

function PageTitle(props: { text: string }) {
  return <Text role="header" class="text-4xl font-bold tracking-tight" style={{ color: token("foreground") }}>{props.text}</Text>;
}

function PageBody(props: { children?: JSX.Element }) {
  return <Scroll class="min-h-0 flex-1">
    <View class="w-full max-w-3xl gap-6 px-6 pt-8 pb-12 lg:px-8">{props.children}</View>
  </Scroll>;
}

type LibraryRowItem = { key: string; word: string; query: string; entryId?: string; note?: string };

function LibraryHeading(props: { icon: "clock" | "bookmark"; title: string; intro: string; count?: string }) {
  return <View class="gap-2">
    <View class="flex-row flex-wrap items-center gap-3">
      <View class="size-10 items-center justify-center rounded-lg" style={{ backgroundColor: token("muted") }}>
        <Icon name={props.icon} color="primary" size={20} />
      </View>
      <PageTitle text={props.title} />
      {props.count && <Text class="text-sm font-medium tabular-nums" style={{ color: token("muted-foreground") }}>
        {props.count}
      </Text>}
    </View>
    <Note text={props.intro} />
  </View>;
}

function briefDefinition(entry: Entry | null, variant: Variant): string {
  const sense = entry?.senses[0];
  if (!sense) return "";
  return translate(sense, variant) ?? sense.en ?? "";
}

function DetailLibrary(props: PageProps & {
  icon: "clock" | "bookmark";
  title: string;
  intro: string;
  emptyText: string;
  listTestID: string;
  idPrefix: string;
  items: () => LibraryRowItem[];
  rowFavorite?: (item: LibraryRowItem, entry: Entry | null) => boolean;
  rowFavoriteDisabled?: (item: LibraryRowItem, entry: Entry | null) => boolean;
  onRowFavorite?: (item: LibraryRowItem, entry: Entry | null) => void;
  onRemove?: (item: LibraryRowItem) => void;
}) {
  const { state, label: t } = props;
  const motion = createMotion({ enter: "fadeInUp", duration: 200 });
  const entries = signal<Record<string, Entry[]>>({});
  const selectedKey = signal("");
  const activeKey = computed(() => {
    const list = props.items();
    const key = selectedKey();
    return list.some((item) => item.key === key) ? key : list[0]?.key ?? "";
  });
  const selectedRoute = linkedSignal(() => { void activeKey(); return 0; });
  const selectedPart = linkedSignal(() => { void activeKey(); void selectedRoute(); return 0; });
  const pending = new Set<string>();
  let alive = true;

  effect(() => () => { alive = false; });

  const load = (queries: string[]) => {
    const loaded = untracked(() => entries());
    for (const query of queries) {
      if (pending.has(query) || Object.prototype.hasOwnProperty.call(loaded, query)) continue;
      pending.add(query);
      void lookup(query).then((found) => {
        pending.delete(query);
        if (!alive) return;
        entries.update((current) => ({ ...current, [query]: found }));
      }).catch((error) => {
        pending.delete(query);
        console.warn("Unable to load library entry", error);
        if (!alive) return;
        entries.update((current) => ({ ...current, [query]: [] }));
      });
    }
  };

  effect(() => {
    if (state.preferencesReady()) load([...new Set(props.items().map((item) => item.query))]);
  });

  const activeItem = () => props.items().find((item) => item.key === activeKey()) ?? null;
  const routesFor = (item: LibraryRowItem | null): Entry[] | undefined => {
    if (!item) return undefined;
    const routes = entries()[item.query];
    if (!routes) return undefined;
    return item.entryId ? routes.filter((route) => route.id === item.entryId) : routes;
  };
  const activeRoutes = computed(() => routesFor(activeItem()));
  const entryFor = (item: LibraryRowItem | null) => routesFor(item)?.[0] ?? null;
  const selectedEntry = () => {
    const routes = activeRoutes();
    return routes ? routes[selectedRoute()] ?? routes[0] ?? null : null;
  };
  const isFavorite = (entry: Entry) => state.data().favorites.some(({ id }) => id === entry.id);
  const rowFavorite = (item: LibraryRowItem, entry: Entry | null) =>
    props.rowFavorite ? props.rowFavorite(item, entry) : entry ? isFavorite(entry) : false;
  const rowFavoriteDisabled = (item: LibraryRowItem, entry: Entry | null) =>
    props.rowFavoriteDisabled ? props.rowFavoriteDisabled(item, entry) : !entry;
  const rowFavoriteToggle = (item: LibraryRowItem, entry: Entry | null) => {
    if (props.onRowFavorite) props.onRowFavorite(item, entry);
    else if (entry) state.toggleFavoriteEntry(entry, item.query);
  };
  const rowDetail = (item: LibraryRowItem, entry: Entry | null) => {
    const brief = briefDefinition(entry, state.variant());
    return item.note ? [item.note, brief].filter(Boolean).join(" · ") : brief;
  };

  return <View class="min-h-0 min-w-0 flex-1 flex-row" style={motion.style}>
    <View class="w-60 shrink-0 border-r xl:w-72" style={{ borderColor: token("border") }}>
      <View class="px-5 pt-7 pb-4">
        <LibraryHeading icon={props.icon} title={props.title} intro={props.intro}
          count={state.preferencesReady() ? sentence("libraryCount", String(props.items().length), state.language()) : undefined} />
      </View>
      {!state.preferencesReady()
        ? <View class="px-5"><Note text={t("libraryLoading")} /></View>
        : props.items().length === 0
          ? <View class="items-start gap-3 px-5 py-6">
            <Note text={props.emptyText} />
            <Button testID="library-search" variant="secondary" label={t("navSearch")} onPress={() => state.navigate("search")} />
          </View>
          : <List testID={props.listTestID} class="min-h-0 min-w-0 w-full flex-1" each={props.items()} estimatedItemSize={68}
            keyExtractor={(item) => item.key} contentClass="gap-1 px-2 pt-1 pb-3">
            {(item) => {
              const entry = () => entryFor(item());
              const favorite = () => rowFavorite(item(), entry());
              return <HistoryRow word={item().word} detail={rowDetail(item(), entry())}
                selected={activeKey() === item().key} favorite={favorite()}
                favoriteLabel={`${t(favorite() ? "favorited" : "favorite")} ${item().word}`}
                disabledFavorite={rowFavoriteDisabled(item(), entry())}
                testID={`${props.idPrefix}-row-${item().key}`}
                favoriteTestID={`${props.idPrefix}-favorite-${item().key}`}
                removeLabel={`${t("removeHistory")} ${item().word}`}
                removeTestID={`${props.idPrefix}-remove-${item().key}`}
                onRemove={props.onRemove ? () => {
                  const current = item();
                  if (activeKey() === current.key) selectedKey.set("");
                  props.onRemove?.(current);
                } : undefined}
                onSelect={() => selectedKey.set(item().key)}
                onToggleFavorite={() => { const current = entry(); rowFavoriteToggle(item(), current); }} />;
            }}
          </List>}
    </View>
    <View class="min-h-0 min-w-0 flex-1">
      {state.preferencesReady() && Boolean(activeKey()) && (activeRoutes() === undefined
        ? <View class="px-6 pt-7 lg:px-8"><Note text={t("libraryLoading")} /></View>
        : !selectedEntry()
          ? <View class="px-6 pt-7 lg:px-8"><Note text={t("emptyEntry")} /></View>
          : <EntryView entry={selectedEntry()!} state={state} label={t}
              routes={activeRoutes()} selectedRoute={selectedRoute()}
              onSelectRoute={(index) => selectedRoute.set(index)}
              selectedPart={selectedPart()} onSelectPart={(index) => selectedPart.set(index)}
              term={activeItem()?.query ?? ""} favorite={isFavorite(selectedEntry()!)}
              onToggleFavorite={() => {
                const item = activeItem();
                const current = selectedEntry();
                if (item && current) state.toggleFavoriteEntry(current, item.query);
              }} />)}
    </View>
  </View>;
}

function HistoryPage(props: PageProps) {
  const history = computed(() => props.state.data().history);
  const items = computed<LibraryRowItem[]>(() => history().map((word) => ({ key: word, word, query: word })));
  return <DetailLibrary {...props} icon="clock" title={props.label("historyTitle")} intro={props.label("historyIntro")}
    emptyText={props.label("historyEmpty")} listTestID="history-list" idPrefix="history" items={items}
    onRemove={(item) => props.state.removeHistory(item.key)} />;
}

function FavoritesPage(props: PageProps) {
  const favorites = computed(() => props.state.data().favorites);
  const items = computed<LibraryRowItem[]>(() => favorites().map((entry) => ({
    key: entry.id, word: entry.word, query: entry.query, entryId: entry.id,
    note: entry.query.toLowerCase() !== entry.word.toLowerCase() ? entry.query : undefined,
  })));
  return <DetailLibrary {...props} icon="bookmark" title={props.label("favoritesTitle")} intro={props.label("favoritesIntro")}
    emptyText={props.label("favoritesEmpty")} listTestID="library-list" idPrefix="favorites" items={items}
    rowFavorite={() => true} rowFavoriteDisabled={() => false}
    onRowFavorite={(item) => props.state.removeFavorite(item.key)} />;
}

function FontSetting(props: {
  title: string; value: () => string; ready: () => boolean; save: (value: string) => void;
  placeholder: string; apply: string; clear: string; noMatch: string; families: string[]; id: string;
}) {
  const draft = linkedSignal(() => props.ready() ? props.value() : "");
  const save = () => { draft.set(draft().trim()); props.save(draft()); };
  return <View class="gap-2">
    <Section text={props.title} />
    {props.families.length > 0
      ? <FontPicker label={props.title} value={props.value()} families={props.families}
          placeholder={props.placeholder} clearLabel={props.clear} emptyLabel={props.noMatch}
          testID={props.id} onSave={props.save} />
      : <View class="flex-row flex-wrap items-center gap-2">
        <Input testID={props.id} accessibilityLabel={props.title} value={draft()} placeholder={props.placeholder}
          class="min-h-10 min-w-44 flex-1 rounded-(--radius) border px-3 text-base"
          style={{ color: token("foreground"), backgroundColor: token("card"), borderColor: token("border") }}
          focusVisibleStyle={{ outlineWidth: 2, outlineColor: token("ring"), outlineOffset: 0 }}
          maxLength={128} submitBehavior="submit" onChange={({ value }) => draft.set(value)} onSubmit={save} />
        <Button testID={`${props.id}-apply`} variant="secondary" label={props.apply} onPress={save} />
      </View>}
  </View>;
}

function Settings(props: PageProps) {
  const { state, label: t } = props;
  const tab = signal<"general" | "display" | "about">("general");
  const info = appInfo();
  const families = Fonts.available() ? Fonts.families() : [];
  const updateConfigured = !info.development && shellInfo().version != null;
  const desktop = platform.os === "macos" || platform.os === "windows" || platform.os === "linux";
  const loginEnabled = signal(false);
  const cliBusy = signal(false);
  const cliPath = signal("");
  const cliError = signal("");
  async function installCli() {
    if (cliBusy()) return;
    cliBusy.set(true);
    cliPath.set("");
    cliError.set("");
    try { cliPath.set(await CommandLine.install(cliAsset)); }
    catch (error) { cliError.set(String(error)); }
    finally { cliBusy.set(false); }
  }
  const loginKnown = signal(false);
  const loginBusy = signal(false);
  const loginMessage = signal<"error" | "approval" | null>(null);
  let loginActive = true;

  async function refreshLogin() {
    if (loginBusy()) return;
    loginBusy.set(true);
    try {
      const enabled = await Application.launchAtLogin();
      if (loginActive) {
        loginEnabled.set(enabled);
        loginKnown.set(true);
        if (enabled) loginMessage.set(null);
      }
    } catch (error) {
      console.warn("Unable to read login item", error);
      if (loginActive) { loginKnown.set(false); loginMessage.set("error"); }
    } finally {
      if (loginActive) loginBusy.set(false);
    }
  }
  async function setLogin(enabled: boolean) {
    if (loginBusy()) return;
    loginBusy.set(true);
    loginMessage.set(null);
    try {
      await Application.setLaunchAtLogin(enabled);
      const actual = await Application.launchAtLogin();
      if (loginActive) {
        loginEnabled.set(actual);
        loginKnown.set(true);
        if (enabled && !actual) loginMessage.set("approval");
      }
    } catch (error) {
      console.warn("Unable to change login item", error);
      try {
        const actual = await Application.launchAtLogin();
        if (loginActive) { loginEnabled.set(actual); loginKnown.set(true); }
      } catch { if (loginActive) loginKnown.set(false); }
      if (loginActive) loginMessage.set("error");
    } finally {
      if (loginActive) loginBusy.set(false);
    }
  }
  if (desktop && !info.development) effect(() => {
    untracked(() => void refreshLogin());
    const stop = currentWindow().on("focusChange", ({ focused }) => { if (focused) void refreshLogin(); });
    return () => { loginActive = false; stop(); };
  });
  return <View class="min-h-0 flex-1">
    <View class="w-full max-w-3xl gap-5 px-6 pt-8 lg:px-8">
    <PageTitle text={t("settingsTitle")} />
    <TabBar label={t("settingsTitle")}>
      {([ { id: "general", name: "settingsGeneral" }, { id: "display", name: "settingsDisplay" }, { id: "about", name: "settingsAbout" } ] as const).map((item) =>
        <TabItem testID={`settings-tab-${item.id}`} label={t(item.name)} selected={tab() === item.id} onPress={() => tab.set(item.id)}>
          <Text class="text-sm font-medium group-selected:text-primary" style={{ color: token("foreground") }}>{t(item.name)}</Text>
        </TabItem>)}
    </TabBar>
    </View>
    <PageBody>
    {tab() === "general" && <>
    {(platform.os === "macos" || platform.os === "windows" || platform.os === "linux") && <>
      <View class="gap-3">
        <Section text={t("selectionLookup")} />
        <Note text={t(platform.os === "windows" ? "selectionNoteWindows" : platform.os === "linux" ? "selectionNoteLinux" : "selectionNote")} />
        <Segmented>
          <Segment testID="selection-on" label={t("selectionEnable")} selected={state.data().selectionLookup}
            onPress={() => { Selection.requestPermission(); state.setSelectionLookup(true); }} />
          <Segment testID="selection-off" label={t("selectionDisable")} selected={!state.data().selectionLookup}
            onPress={() => state.setSelectionLookup(false)} />
        </Segmented>
        {platform.os !== "linux" && <>
          <Text class="text-sm" style={{ color: token("muted-foreground") }}>{t("selectionModifier")}</Text>
          <Segmented>
            <Segment testID="selection-modifier-alt" label={platform.os === "macos" ? "Option" : "Alt"} selected={state.data().selectionModifier === "alt"}
              onPress={() => state.setSelectionModifier("alt")} />
            <Segment testID="selection-modifier-control" label="Control" selected={state.data().selectionModifier === "control"}
              onPress={() => state.setSelectionModifier("control")} />
          </Segmented>
        </>}
        {platform.os === "macos" && state.data().selectionLookup && !state.selectionTrusted() && <Note warning text={t("selectionPermission")} />}
        {platform.os === "linux" && state.data().selectionLookup && !state.selectionTrusted() && <Note warning text={t("selectionPermissionLinux")} />}
      </View>
      <Rule />
    </>}
    {(platform.os === "macos" || platform.os === "windows" || platform.os === "linux") && <>
      <View class="gap-3">
        <Section text={t(platform.os === "macos" ? "menuBarIcon" : "trayIcon")} />
        <Note text={t(platform.os === "macos" ? "menuBarNote" : "trayNote")} />
        {platform.os === "linux" && <Note text={t("trayLinuxNote")} />}
        <Segmented>
          <Segment testID="menu-bar-show" label={t("show")} selected={state.data().showMenuBarIcon}
            onPress={() => state.setMenuBarIcon(true)} />
          <Segment testID="menu-bar-hide" label={t("hide")} selected={!state.data().showMenuBarIcon}
            onPress={() => state.setMenuBarIcon(false)} />
        </Segmented>
      </View>
      <Rule />
    </>}
    </>}
    {tab() === "display" && platform.os === "macos" && <>
      <View class="gap-3">
        <Section text={t("sidebarIcon")} />
        <Note text={t("sidebarIconNote")} />
        <View class="flex-row flex-wrap gap-2">
          {([
            { id: "cozydict", label: "iconCozydict" },
            { id: "orange", label: "iconOrange" },
            { id: "gray", label: "iconGray" },
            { id: "siamese", label: "iconSiamese" },
            { id: "white", label: "iconWhite" },
          ] as const).map((item) => <IconChoice image={item.id} label={t(item.label)} testID={`sidebar-icon-${item.id}`}
            selected={state.data().sidebarIcon === item.id} onPress={() => state.setSidebarIcon(item.id)} />)}
        </View>
      </View>
      <Rule />
    </>}
    {tab() === "general" && desktop && <>
      <View class="gap-2">
        <Switch testID="launch-at-login" label={t("launchAtLogin")} checked={loginEnabled()}
          disabled={info.development || loginBusy() || !loginKnown()} onChange={(enabled) => void setLogin(enabled)} />
        <Note text={t(info.development ? "launchAtLoginDevelopment" : "launchAtLoginNote")} />
        {loginMessage() && <Note warning text={t(loginMessage() === "approval" ? "launchAtLoginApproval" : "launchAtLoginError")} />}
      </View>
      <Rule />
    </>}
    {tab() === "display" && <>
    <View class="gap-3">
      <Section text={t("theme")} />
      <Note text={t("themeNote")} />
      <Segmented>
        {(state.omarchyAvailable() ? (["light", "dark", "system", "omarchy"] as const) : (["light", "dark", "system"] as const)).map((theme) => <Segment
          testID={`theme-${theme}`}
          label={t(theme === "light" ? "themeLight" : theme === "dark" ? "themeDark" : theme === "system" ? "themeSystem" : "themeOmarchy")}
          selected={state.theme() === theme}
          onPress={() => state.setTheme(theme)}
        />)}
      </Segmented>
    </View>
    <Rule />
    {desktop && <>
      <View class="gap-2">
        <View class="flex-row items-center justify-between gap-3">
          <Section text={t("backgroundTransparency")} />
          <Text testID="background-transparency-value" class="text-sm font-medium" style={{ color: token("muted-foreground") }}>{`${state.backgroundTransparency()}%`}</Text>
        </View>
        <Note text={t(platform.os === "windows" ? "backgroundTransparencyWindows" : "backgroundTransparencyNote")} />
        <Slider testID="background-transparency" label={t("backgroundTransparency")}
          value={state.backgroundTransparency()} min={0} max={70} step={5}
          disabled={!state.preferencesReady() || platform.os === "windows"}
          onChange={state.previewBackgroundTransparency} onChangeEnd={state.saveBackgroundTransparency} />
      </View>
      <Rule />
    </>}
    <View class="gap-2">
      <Switch testID="mascot-animation" label={t("mascotAnimation")}
        checked={state.data().mascotAnimation} onChange={state.setMascotAnimation} />
      <Note text={t("mascotAnimationNote")} />
    </View>
    <Rule />
    <View class="gap-4">
      <Note text={t("fontNote")} />
      <FontSetting title={t("interfaceFont")} value={() => state.data().interfaceFont} ready={state.preferencesReady}
        save={state.setInterfaceFont} placeholder={t("fontPlaceholder")} apply={t("fontApply")}
        clear={t("fontClear")} noMatch={t("fontNoMatch")} families={families} id="interface-font" />
      <FontSetting title={t("readingFont")} value={() => state.data().readingFont} ready={state.preferencesReady}
        save={state.setReadingFont} placeholder={t("fontPlaceholder")} apply={t("fontApply")}
        clear={t("fontClear")} noMatch={t("fontNoMatch")} families={families} id="reading-font" />
    </View>
    <Rule />
    </>}
    {tab() === "general" && <>
    <View class="gap-3">
      <Section text={t("interfaceLanguage")} />
      <Note text={t("interfaceNote")} />
      <Segmented>
        <Segment testID="interface-en" label="English" selected={state.language() === "en"}
          onPress={() => state.setLanguage("en")} />
        <Segment testID="interface-zh" label="简体中文" selected={state.language() === "zh"}
          onPress={() => state.setLanguage("zh")} />
        <Segment testID="interface-hant" label="繁體中文" selected={state.language() === "hant"}
          onPress={() => state.setLanguage("hant")} />
      </Segmented>
    </View>
    <Rule />
    <View class="gap-3">
      <Section text={t("definitionsLanguage")} />
      <Note text={t("definitionsNote")} />
      <Segmented>
        <Segment testID="simplified" label="简体中文" selected={state.variant() === "simplified"}
          onPress={() => state.setVariant("simplified")} />
        <Segment testID="traditional" label="繁體中文" selected={state.variant() === "traditional"}
          onPress={() => state.setVariant("traditional")} />
      </Segmented>
    </View>
    <Rule />
    <View class="gap-2">
      <Section text={t("pronunciation")} />
      <Note text={t("pronunciationNote")} />
    </View>
    <Rule />
    {desktop && <>
      <View class="gap-2">
        <Section text={t("cliTitle")} />
        <Note text={t("cliNote")} />
        <Note text={t(platform.os === "windows" ? "cliLocationWindows" : "cliLocationUnix")} />
        {info.development && <Note text={t("cliDevelopment")} />}
        <Button testID="install-cli" variant="secondary" class="self-start" label={t(cliBusy() ? "cliInstalling" : "cliInstall")}
          disabled={info.development || cliBusy()} onPress={() => void installCli()} />
        {Boolean(cliPath()) && <><Note text={`${t("cliInstalled")} ${cliPath()}`} /><Note text={t("cliPathNote")} /></>}
        {Boolean(cliError()) && <Note warning text={`${t("cliError")} ${cliError()}`} />}
      </View>
      <Rule />
    </>}
    </>}
    {tab() === "about" && <>
    <View class="gap-2">
      <Section text={t("dictionaryData")} />
      <Note text="open-learner-dict v1.1.0 · greypapl · CC BY-SA 4.0" />
      <View class="flex-row flex-wrap gap-2">
        <Button variant="secondary" label={t("source")}
          onPress={() => void openUrl("https://github.com/greypapl/open-learner-dict/releases/tag/v1.0.0")} />
        <Button variant="secondary" label={t("license")}
          onPress={() => void openUrl("https://creativecommons.org/licenses/by-sa/4.0/")} />
      </View>
    </View>
    <Rule />
    <View class="gap-2">
      <Section text={t("appUpdates")} />
      {info.version && <Note text={`Cozydict ${info.version}`} />}
      {!updateConfigured && <Note text={t(info.development ? "updatesDevelopment" : "updatesUnconfigured")} />}
      <UpdateSettings updater={props.updater} label={t} />
      <Button testID="check-updates" variant="secondary" class="self-start" label={t("checkUpdates")}
        disabled={!updateConfigured}
        onPress={() => void props.updater.check(state.language() === "hant" ? "zh-TW" : state.language())} />
    </View>
    </>}
    </PageBody>
  </View>;
}

export function LibraryPage(props: PageProps) {
  return <>
    {props.state.page() === "history" && <HistoryPage {...props} />}
    {props.state.page() === "favorites" && <FavoritesPage {...props} />}
    {props.state.page() === "settings" && <Settings {...props} />}
  </>;
}
