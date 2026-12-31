import { DesktopSupport, Selection } from "cozydict-native";
import { appInfo, computed, createMotion, effect, Image, LayoutAnimation, List, mount, platform, reduceMotion, signal, Text, token, View, windowSize } from "nsh";
import { shellInfo } from "nsh/updater";
import { Input } from "nsh/base";
import { Application, currentWindow, titleBar, Tray } from "nsh/desktop";
import type { Point, ViewRef } from "nsh/types";
import catBook from "./assets/sidebar-dictionary.webp";
import catSprites from "./assets/cat-sprites.webp";
import menuCat from "./assets/menu-cat.svg";
import { startSelectionLookup } from "./src/selection-lookup";
import { sentence } from "./src/copy";
import { containsHan, translate, type RelatedEntry } from "./src/dictionary";
import { EntryView } from "./src/entry-view";
import { LibraryPage } from "./src/library-pages";
import { createDictionaryState, type DictionaryState, type Label } from "./src/state";
import { Button, Icon, Note, PressRow } from "./src/ui";
import { createUpdater } from "./src/updater";
import { UpdateOverlay } from "./src/update-overlay";

type ScreenProps = { state: DictionaryState; label: Label };

/** Adjust only background colors, leaving text and controls fully opaque. */
function background(role: "background" | "sidebar", transparency: number): string {
  const base = token(role);
  return transparency > 0 && platform.os !== "windows" ? `color-mix(in srgb, ${base} ${100 - transparency}%, transparent)` : base;
}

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
function Sidebar(props: ScreenProps & { toggle: () => void; walking: () => boolean; setPerch: (view: ViewRef) => void }) {
  const { state, label: t } = props;
  const bar = titleBar();
  // Keep the toggle to the right of the native window controls, even in the narrow rail.
  const sidebarWidth = () => Math.max(176, bar.left + 48);
  return <View testID="sidebar" class="shrink-0 justify-between border-r pb-4"
    style={{ width: sidebarWidth(), backgroundColor: background("sidebar", state.backgroundTransparency()), borderColor: token("border") }}>
    <View class="gap-5">
      <View desktop={{ windowDrag: true }} class="flex-row items-center justify-end px-3"
        style={{ height: bar.height || barFallback }}>
        <View desktop={{ windowDrag: false }}>
          <Button testID="toggle-sidebar" label={t("collapseSidebar")}
            icon="sidebarClose" iconOnly variant="nav" onPress={props.toggle} />
        </View>
      </View>
      <View class="gap-5 px-3">
        <View class="gap-1">
          {navigation.map((item) => <Button testID={`nav-${item.page}`} variant="nav"
            label={t(item.name)} icon={item.icon}
            selected={state.page() === item.page} onPress={() => state.navigate(item.page)} />)}
        </View>
      </View>
    </View>
    <View class="items-center gap-2 px-3">
      <View style={{ width: 160, height: 109, pointerEvents: "none" }}>
        <Image testID="mascot-book" src={catBook} accessible={false} class="absolute bottom-0 left-0"
          style={{ width: 160, height: 38, objectFit: "contain" }} />
        <View ref={props.setPerch} testID="mascot-asleep" accessible={false} class="absolute bottom-5 left-2"
          style={{ width: spriteWidth, height: spriteHeight, overflow: "hidden", visibility: props.walking() ? "hidden" : "visible" }}>
          <CatFrame pose={catPose.sleep} />
        </View>
      </View>
      <Text class="w-full text-center text-xs" style={{ color: token("sidebar-foreground") }}>{"Better Words,\nA Brighter You"}</Text>
    </View>
  </View>;
}

/** The toolbar: the app's whole search, open on every page. */
function Toolbar(props: ScreenProps & { sidebarOpen: boolean; toggleSidebar: () => void }) {
  const { state, label: t } = props;
  const submit = () => void state.openWord(state.input());
  const bar = titleBar();
  return <View class="shrink-0 border-b" style={{ borderColor: token("border") }}>
    <View
      desktop={{ windowDrag: true }}
      class="flex-row items-center px-6 lg:px-8"
      style={{
        minHeight: bar.height || barFallback,
        // Windows and GTK draw their window buttons at this end of the bar.
        paddingRight: bar.right > 0 ? bar.right + 24 : undefined,
        paddingLeft: !props.sidebarOpen && bar.left > 0 ? bar.left + 12 : undefined
      }}
    >
      {!props.sidebarOpen && <View desktop={{ windowDrag: false }} class="mr-2">
        <Button testID="toggle-sidebar" label={t("expandSidebar")} icon="sidebarOpen" iconOnly variant="plain" onPress={props.toggleSidebar} />
      </View>}
      <View
        desktop={{ windowDrag: false }}
        class="max-w-sm min-h-8 min-w-0 flex-1 flex-row items-center gap-1 rounded-(--radius) px-3"
        style={{ backgroundColor: token("muted") }}
        focusWithinStyle={{ outlineWidth: 2, outlineColor: token("ring"), outlineOffset: 0, borderRadius: token("radius") }}>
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

function ReverseResults(props: { state: DictionaryState }) {
  const matchingDefinition = (match: RelatedEntry) => {
    const preferred = translate(match, props.state.variant());
    const term = props.state.term();
    return preferred?.includes(term) ? preferred : [match.zh, match.zhHant].find((value) => value?.includes(term));
  };
  return <View class="mx-auto w-full max-w-3xl min-h-0 flex-1 gap-4 px-6 pt-7 pb-4 lg:px-8">
    <Text role="header" class="text-2xl font-bold text-foreground">
      {sentence("reverseResults", props.state.term(), props.state.language())}
    </Text>
    <List testID="reverse-results" class="min-h-0 flex-1" each={props.state.reverseResults()} estimatedItemSize={62}
      keyExtractor={(match) => match.id}>
      {(match) => <PressRow testID={`reverse-result-${match().id}`} class="flex-row items-center gap-3 px-3 py-2.5"
        label={`${match().word} · ${matchingDefinition(match()) ?? ""}`}
        onPress={() => { const { query, id } = match(); void props.state.openWord(query, id); }}>
        <View class="min-w-0 flex-1 gap-0.5">
          <Text class="text-lg font-semibold text-foreground">{match().word}</Text>
          <Text class="text-sm leading-6 text-muted-foreground"
            style={{ fontFamily: props.state.data().readingFont || "system-ui" }}>{matchingDefinition(match())}</Text>
        </View>
        <Icon name="arrow" color="muted-foreground" size={16} />
      </PressRow>}
    </List>
  </View>;
}

function SearchScreen(props: ScreenProps) {
  const { state, label: t } = props;
  return <>
    {!state.loading() && state.entry() && <EntryView {...props} entry={state.entry()!} />}
    {!state.loading() && state.reverseResults().length > 0 && <ReverseResults state={state} />}
    {(state.loading() || (!state.entry() && state.reverseResults().length === 0)) && <View class="mx-auto w-full max-w-3xl gap-3 px-6 py-8">
      <Note warning={state.failed()} text={state.loading()
        ? t("loadingDictionary")
        : state.failed()
          ? t("loadFailed")
          : sentence(containsHan(state.term()) ? "reverseNotFound" : "notFound", state.term(), state.language())} />
      {state.failed() && <Button label={t("retry")} variant="secondary" class="self-start"
        onPress={() => void state.openWord(state.term())} />}
    </View>}
  </>;
}

// The 2× atlas starts with the resting poses, followed by a six-frame walk cycle.
const catPose = { sleep: 0, wake: 1, stand: 2, jump: 3, firstStep: 4 };
const spriteWidth = 144;
const spriteHeight = 120;
const spriteColumns = 5;
const edgeInset = 8;
const jumpDistance = 130;
const mascotStartDelay = 3000;

function CatFrame(props: { pose: number; testID?: string }) {
  return <Image testID={props.testID} src={catSprites} accessible={false} style={{ position: "absolute",
    width: spriteWidth * spriteColumns, height: spriteHeight * 2,
    left: -(props.pose % spriteColumns) * spriteWidth, top: -Math.floor(props.pose / spriteColumns) * spriteHeight }} />;
}

/** A quiet, noninteractive mascot visit, bounded by the current window size. */
function CatWalk(props: { walking: () => boolean; setWalking: (walking: boolean) => void; perch: () => ViewRef | undefined }) {
  const sprite = signal(catPose.sleep);
  const travel = createMotion();
  const turn = createMotion();
  effect(() => {
    const { width, height } = windowSize();
    let stopped = false;
    let delay: ReturnType<typeof setTimeout>;
    let finishRest: (() => void) | undefined;
    let steps: ReturnType<typeof setInterval> | undefined;

    const rest = async (pose: number, duration: number) => {
      sprite.set(pose);
      await new Promise<void>((resolve) => {
        finishRest = resolve;
        delay = setTimeout(resolve, duration);
      });
      finishRest = undefined;
      return !stopped;
    };
    const jump = async (from: Point, to: Point) => {
      const translateY = Array.from({ length: 13 }, (_, index) => {
        const t = index / 12;
        return from.y + (to.y - from.y) * t - 4 * 76 * t * (1 - t);
      });
      sprite.set(catPose.jump);
      const result = await travel.play({
        keyframes: { translateX: [from.x, to.x], translateY },
        duration: 720,
        easing: "linear",
      });
      return result.finished && !stopped;
    };
    const walk = async (from: number, to: number) => {
      let step = 0;
      sprite.set(catPose.firstStep);
      steps = setInterval(() => {
        step = (step + 1) % 6;
        sprite.set(catPose.firstStep + step);
      }, 110);
      const result = await travel.play({
        keyframes: { translateX: [from, to] },
        duration: Math.max(1200, Math.abs(to - from) * 19),
        easing: "linear",
      });
      clearInterval(steps);
      steps = undefined;
      return result.finished && !stopped;
    };
    const turnAround = async (side: number) => {
      sprite.set(catPose.stand);
      const result = await turn.play({ keyframes: { scaleX: [side, -side] }, duration: 280, easing: "easeInOut" });
      return result.finished && !stopped;
    };
    const visit = async () => {
      const perch = await props.perch()?.measure();
      if (stopped) return;
      if (!perch) {
        delay = setTimeout(() => void visit(), mascotStartDelay);
        return;
      }
      const home = perch.pagePosition;
      const edge = Math.max(home.x, width - spriteWidth - edgeInset);
      const floor = { x: Math.min(edge, home.x + jumpDistance), y: height - spriteHeight - edgeInset };
      travel.translateX.set(home.x);
      travel.translateY.set(home.y);
      turn.reset();
      sprite.set(catPose.sleep);
      props.setWalking(true);
      try {
        if (!(await rest(catPose.sleep, 450))) return;
        if (!(await rest(catPose.wake, 500))) return;
        if (!(await rest(catPose.stand, 400))) return;
        if (!(await jump(home, floor))) return;
        if (!(await walk(floor.x, edge))) return;
        if (!(await turnAround(1))) return;
        if (!(await walk(edge, floor.x))) return;
        if (!(await jump(floor, home))) return;
        if (!(await turnAround(-1))) return;
        if (!(await rest(catPose.wake, 500))) return;
        await rest(catPose.sleep, 450);
      } finally {
        if (!stopped) {
          props.setWalking(false);
          delay = setTimeout(() => void visit(), 45000);
        }
      }
    };
    delay = setTimeout(() => void visit(), mascotStartDelay);
    return () => {
      stopped = true;
      clearTimeout(delay);
      finishRest?.();
      clearInterval(steps);
      travel.stop();
      turn.stop();
      props.setWalking(false);
    };
  });
  return <View accessible={false} class="absolute left-0 top-0" style={{ ...travel.style, pointerEvents: "none" }}>
    <View testID="walking-cat" accessible={false} style={{ width: spriteWidth, height: spriteHeight,
      visibility: props.walking() ? "visible" : "hidden", overflow: "hidden", transform: turn.transform }}>
      <CatFrame pose={sprite()} testID="mascot-sprites" />
    </View>
  </View>;
}

function App() {
  let perch: ViewRef | undefined;
  const walking = signal(false);
  const state = createDictionaryState();
  const updater = createUpdater();
  const sidebarOpen = signal(true);
  const toggleSidebar = () => {
    if (!reduceMotion()) LayoutAnimation.configureNext({
      duration: 220,
      create: { type: "easeOut", property: "opacity" },
      update: { type: "easeInEaseOut" },
      delete: { type: "easeIn", property: "opacity" },
    });
    sidebarOpen.update((open) => !open);
    walking.set(false);
  };
  const animateMascot = computed(() => sidebarOpen() && state.preferencesReady() && state.data().mascotAnimation && !reduceMotion());
  const label = state.label;
  if (!appInfo().development && shellInfo().version != null) {
    let checked = false;
    effect(() => {
      if (!checked && state.preferencesReady()) {
        checked = true;
        const locale = state.language() === "hant" ? "zh-TW" : state.language();
        void Promise.resolve().then(() => updater.check(locale, true));
      }
    });
  }
  if (platform.os === "macos" || platform.os === "windows" || platform.os === "linux") startSelectionLookup(state);
  if (platform.os === "macos" || platform.os === "windows" || platform.os === "linux") {
    const window = currentWindow();
    if (platform.os === "macos") window.set({ transparent: true });
    if (platform.os === "linux") {
      void DesktopSupport.prepareTransparentWindows().then(() => window.set({ transparent: true }))
        .catch((error) => console.warn("Unable to prepare transparent windows", error));
    }
    const available = signal(platform.os !== "linux");
    const trayEnabled = () => state.preferencesReady() && state.data().showMenuBarIcon && available();
    const show = () => { window.show(); window.focus(); };
    if (platform.os === "linux") effect(() => {
      let alive = true;
      let checking = false;
      const check = async () => {
        if (checking) return;
        checking = true;
        try {
          const next = await DesktopSupport.trayAvailable();
          if (!alive) return;
          if (available() && !next && !window.state()?.visible) window.show();
          available.set(next);
        } catch (error) {
          console.warn("Unable to check Linux system tray", error);
          if (alive) {
            if (available() && !window.state()?.visible) window.show();
            available.set(false);
          }
        } finally { checking = false; }
      };
      void check();
      const timer = setInterval(() => void check(), 5000);
      return () => { alive = false; clearInterval(timer); };
    });
    window.on("closePress", () => {
      if (trayEnabled()) window.hide();
    });
    if (platform.os === "macos") Application.on("reopen", show);
    effect(() => {
      const enabled = trayEnabled();
      window.set({ closeOnPress: !enabled });
      Tray.set(enabled ? {
        icon: menuCat,
        tooltip: "Cozydict",
        menu: [
          { label: state.label("trayOpen"), onSelect: show },
          { label: state.label("navSettings"), onSelect: () => { state.navigate("settings"); show(); } },
          { label: state.label("selectionLookup"), checked: state.data().selectionLookup,
            onSelect: () => {
              const enabled = !state.data().selectionLookup;
              if (enabled) Selection.requestPermission();
              state.setSelectionLookup(enabled);
            } },
          { label: state.label("mascotAnimation"), checked: state.data().mascotAnimation,
            onSelect: () => state.setMascotAnimation(!state.data().mascotAnimation) },
          { label: state.label("trayQuit"), onSelect: () => Application.quit() },
        ],
      } : null);
    });
  }
  return <View class="flex-1 flex-row">
    {sidebarOpen() && <Sidebar state={state} label={label} walking={walking}
      setPerch={(view) => { perch = view; }} toggle={toggleSidebar} />}
    <View testID="app-background" class="min-h-0 min-w-0 flex-1"
      style={{ backgroundColor: background("background", state.backgroundTransparency()) }}>
      {state.storageError() && <View class="border-b px-6 py-2" style={{ borderColor: token("border") }}>
        <Note warning text={label("storageError")} />
      </View>}
      <Toolbar state={state} label={label} sidebarOpen={sidebarOpen()} toggleSidebar={toggleSidebar} />
      {state.page() === "search"
        ? <SearchScreen state={state} label={label} />
        : <LibraryPage state={state} label={label} updater={updater} />}
    </View>
    {animateMascot() && <CatWalk walking={walking} setWalking={(value) => walking.set(value)} perch={() => perch} />}
    <UpdateOverlay updater={updater} state={state} />
  </View>;
}

mount(App);
