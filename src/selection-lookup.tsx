import { Selection } from "cozydict-native";
import { computed, createMotion, effect, platform, reduceMotion, Scroll, signal, Text, token, untracked, View, type MotionSpec } from "nsh";
import { displays, Window } from "nsh/desktop";
import { lookup, translate, type Entry } from "./dictionary";
import type { DictionaryState } from "./state";
import { Button, color, Note } from "./ui";

type SelectedText = { text: string; pid: number; x: number; y: number; width?: number; height?: number;
  monitor?: { name: string; scale: number; nativeX: number; nativeY: number; width: number; height: number; primary: boolean } };
const popupWidth = 360;
const popupHeight = 240;
const maxHaloSize = 200;

// The card spins out of a point and unwinds as it grows; closing pulls it back into the center.
const panelEnter: MotionSpec = {
  keyframes: [
    { offset: 0, opacity: 0, scale: 0.05, rotate: -260 },
    { offset: 0.3, opacity: 1, scale: 0.28, rotate: -170 },
    { offset: 0.55, opacity: 1, scale: 0.5, rotate: -80 },
    { offset: 0.78, opacity: 1, scale: 0.8, rotate: -8 },
    { offset: 0.92, opacity: 1, scale: 0.94, rotate: -2 },
    { offset: 1, opacity: 1, scale: 1, rotate: 0 },
  ],
  duration: 420,
  easing: "easeOut",
};
const panelExit: MotionSpec = {
  keyframes: [
    { offset: 0, opacity: 1, scale: 1, rotate: 0 },
    { offset: 0.2, opacity: 1, scale: 0.8, rotate: 6 },
    { offset: 0.45, opacity: 1, scale: 0.5, rotate: 80 },
    { offset: 0.7, opacity: 1, scale: 0.26, rotate: 170 },
    { offset: 0.88, opacity: 0.85, scale: 0.12, rotate: 260 },
    { offset: 1, opacity: 0, scale: 0.02, rotate: 340 },
  ],
  duration: 280,
  easing: "easeIn",
};
const haloEnter: MotionSpec = {
  keyframes: [
    { offset: 0, opacity: 0, scale: 0.08 },
    { offset: 0.35, opacity: 0.75, scale: 0.85 },
    { offset: 1, opacity: 0, scale: 1.15 },
  ],
  duration: 460,
  easing: "easeOut",
};
const haloExit: MotionSpec = {
  keyframes: [
    { offset: 0, opacity: 0, scale: 1.15 },
    { offset: 0.4, opacity: 0.75, scale: 0.78 },
    { offset: 1, opacity: 0, scale: 0.05 },
  ],
  duration: 280,
  easing: "easeIn",
};

/** Watches only while enabled and records successful lookups in history. */
export function startSelectionLookup(state: DictionaryState) {
  const word = signal("");
  const result = signal<Entry | null>(null);
  const loading = signal(false);
  const panelHeight = signal(120);
  const enabled = computed(() => state.preferencesReady() && state.data().selectionLookup);
  let previous = "";
  let revision = 0;
  let reading = false;
  let active = false;
  let checkingPress = false;
  let primed = false;
  let pendingKey = "";
  let pendingHits = 0;
  let closing = false;
  let closeGeneration = 0;
  let exitPanel: (() => Promise<void>) | undefined;
  let enterPanel: (() => void) | undefined;
  type Placement = { selection: SelectedText; chosen: ReturnType<typeof displays>[number] | undefined; watchScale: number };
  let placement: Placement | null = null;

  function layoutPanel(height: number) {
    if (!placement) return null;
    const { selection, chosen, watchScale } = placement;
    const monitor = selection.monitor;
    const area = chosen?.visibleBounds;
    const selectionX = selection.x + (monitor ? chosen?.bounds.origin.x ?? 0 : 0);
    const selectionY = selection.y + (monitor ? chosen?.bounds.origin.y ?? 0 : 0);
    const x = area ? Math.max(area.origin.x, Math.min(selectionX, area.origin.x + area.size.width - popupWidth)) : selectionX;
    const below = selectionY + (selection.height ?? 0) + 8;
    const above = selectionY - height - 8;
    const desiredY = area && below + height > area.origin.y + area.size.height ? above : below;
    const y = area ? Math.max(area.origin.y, Math.min(desiredY, area.origin.y + area.size.height - height)) : desiredY;
    const watchX = monitor && chosen ? monitor.nativeX + (x - chosen.bounds.origin.x) * monitor.scale : x;
    const watchY = monitor && chosen ? monitor.nativeY + (y - chosen.bounds.origin.y) * monitor.scale : y;
    return { x, y, watchX, watchY, watchScale };
  }

  function syncPanelPosition() {
    const existing = Window.get("selection-lookup");
    if (!existing || closing) return;
    const height = panelHeight();
    const position = layoutPanel(height);
    if (!position) return;
    existing.setBounds({ origin: { x: position.x, y: position.y } });
    void Selection.placePanel(position.x, position.y, popupWidth, height).catch((error) => console.warn("Unable to place selection panel", error));
    if (platform.os !== "linux") {
      void Selection.watchOutsidePress(position.watchX, position.watchY, popupWidth * position.watchScale, height * position.watchScale)
        .catch((error) => console.warn("Unable to update selection panel click monitor", error));
    }
  }

  function resizePanel(next: number) {
    if (next === panelHeight() || next <= 0) return;
    panelHeight.set(next);
    syncPanelPosition();
  }

  function stopPressWatch() {
    void Selection.stopOutsidePress().catch((error) => console.warn("Unable to stop selection panel click monitor", error));
  }

  function closePopup(after?: () => void) {
    const existing = Window.get("selection-lookup");
    if (!existing) {
      stopPressWatch();
      after?.();
      return;
    }
    if (closing) return;
    closing = true;
    const generation = ++closeGeneration;
    const finish = () => {
      if (generation !== closeGeneration) return;
      closing = false;
      Window.get("selection-lookup")?.close();
      stopPressWatch();
      after?.();
    };
    if (reduceMotion() || !exitPanel) {
      finish();
      return;
    }
    void exitPanel().then(finish);
  }

  function Popup() {
    const still = reduceMotion();
    const card = createMotion(still ? {} : { initial: { opacity: 0, scale: 0.05, rotate: -260 }, enter: panelEnter });
    const halo = createMotion(still ? {} : { initial: { opacity: 0, scale: 0.08 }, enter: haloEnter });
    exitPanel = async () => {
      if (still) return;
      await Promise.all([card.play(panelExit), halo.play(haloExit)]);
    };
    enterPanel = () => {
      if (still) return;
      void card.play(panelEnter);
      void halo.play(haloEnter);
    };
    const haloDiameter = () => Math.min(maxHaloSize, Math.max(48, Math.floor(panelHeight() / 1.2)));
    return <View class="w-full" style={{ width: popupWidth }}>
      <View accessible={false} style={{ display: still ? "none" : "flex", position: "absolute", left: (popupWidth - haloDiameter()) / 2, top: (panelHeight() - haloDiameter()) / 2,
        width: haloDiameter(), height: haloDiameter(), borderRadius: haloDiameter() / 2, borderWidth: 2, borderColor: token("primary"),
        pointerEvents: "none", ...halo.style }} />
      <View class="w-full gap-3 overflow-hidden rounded-(--radius) border p-4"
        onLayout={({ bounds }) => resizePanel(Math.ceil(bounds.size.height))}
        style={{ maxHeight: popupHeight, backgroundColor: token("card"), borderColor: token("border"), ...card.style }}>
        <View class="flex-row items-center justify-between gap-2">
          <Text role="header" class="min-w-0 flex-1 text-2xl font-bold" style={{ color: token("foreground") }}>{word()}</Text>
          <View class="rounded-md" style={{ backgroundColor: color("wash-hover") }}>
            <Button label={state.label("selectionClose")} icon="close" iconOnly variant="plain" size="sm"
              onPress={() => closePopup()} />
          </View>
        </View>
        {result() && <View class="flex-row flex-wrap gap-3">
          {(result()!.ipaUs || result()!.senses.find((sense) => sense.ipaUs)?.ipaUs) && <Text testID="selection-ipa-us" class="text-sm" style={{ color: token("muted-foreground") }}>
            {`${state.label("us")} /${result()!.ipaUs || result()!.senses.find((sense) => sense.ipaUs)?.ipaUs}/`}
          </Text>}
          {(result()!.ipaUk || result()!.senses.find((sense) => sense.ipaUk)?.ipaUk) && <Text testID="selection-ipa-uk" class="text-sm" style={{ color: token("muted-foreground") }}>
            {`${state.label("uk")} /${result()!.ipaUk || result()!.senses.find((sense) => sense.ipaUk)?.ipaUk}/`}
          </Text>}
        </View>}
        <Scroll class="min-h-0 shrink">
          {loading() ? <Note text={state.label("selectionLoading")} /> : result()
            ? <View class="gap-2">
                {result()!.senses.map((sense) => <View class="gap-1">
                  {translate(sense, state.variant()) && <Text class="text-base font-medium" style={{ color: token("foreground"), fontFamily: state.data().readingFont || "system-ui" }}>{translate(sense, state.variant())}</Text>}
                  {sense.en && <Text class="text-sm" style={{ color: token("muted-foreground"), fontFamily: state.data().readingFont || "system-ui" }}>{sense.en}</Text>}
                </View>)}
              </View>
            : <Note text={state.label("selectionNotFound")} />}
        </Scroll>
      </View>
    </View>;
  }

  async function showPopup(selection: SelectedText, generation: number) {
    const screens = displays();
    const monitor = selection.monitor;
    const display = monitor
      ? screens.find((item) => item.primary === monitor.primary && item.name === monitor.name &&
          Math.abs(item.bounds.size.width - monitor.width) < 2 && Math.abs(item.bounds.size.height - monitor.height) < 2)
        ?? screens.find((item) => item.primary === monitor.primary && item.name === monitor.name)
        ?? screens.find((item) => item.primary === monitor.primary)
      : screens.find((item) => {
          const { origin, size } = item.bounds;
          return selection.x >= origin.x && selection.x < origin.x + size.width && selection.y >= origin.y && selection.y < origin.y + size.height;
        });
    const chosen = display ?? screens[0];
    placement = { selection, chosen, watchScale: monitor?.scale ?? 1 };
    const height = panelHeight();
    const position = layoutPanel(height)!;
    await Selection.watchOutsidePress(position.watchX, position.watchY, popupWidth * position.watchScale, height * position.watchScale)
      .catch((error) => console.warn("Unable to start selection panel click monitor", error));
    if (!active || generation !== revision) {
      stopPressWatch();
      return;
    }
    const reopening = closing;
    closeGeneration++;
    closing = false;
    const existing = Window.get("selection-lookup");
    if (existing) {
      existing.setBounds({ origin: { x: position.x, y: position.y } });
      existing.show();
      if (reopening) enterPanel?.();
    } else {
      const ref = Window.open(Popup, { id: "selection-lookup", title: "Cozydict Selection", kind: "panel", level: "floating", defaultSize: { width: popupWidth, height },
        defaultPosition: { x: position.x, y: position.y }, sizeToContent: "height", focusable: false, activate: false, resizable: false, frame: "none", transparent: true, shadow: true });
      ref.on("close", stopPressWatch);
      // The compositor can keep the window centered while GTK applies the content height;
      // place it again once the new bounds have settled.
      ref.on("boundsChange", () => syncPanelPosition());
      setTimeout(() => syncPanelPosition(), 0);
    }
    syncPanelPosition();
  }

  async function poll() {
    if (!active || reading) return;
    reading = true;
    const generation = revision;
    try {
      if (platform.os === "linux" && !primed) {
        primed = true;
        await Selection.prime();
        if (!active || generation !== revision) return;
      }
      const trusted = await Selection.trusted();
      if (!active || generation !== revision) return;
      state.selectionTrusted.set(trusted);
      if (!trusted) {
        previous = "";
        closePopup(() => untracked(() => {
          word.set("");
          result.set(null);
        }));
        return;
      }
      const modifier = state.data().selectionModifier;
      const value = await Selection.read(modifier);
      if (!active || generation !== revision || modifier !== state.data().selectionModifier) return;
      if (!value) {
        previous = "";
        pendingKey = "";
        pendingHits = 0;
        if (platform.os === "linux") closePopup();
        return;
      }
      const selection = JSON.parse(value) as SelectedText;
      const key = `${modifier}:${selection.pid}:${selection.text}${selection.height ? `:${selection.x}:${selection.y}:${selection.width}:${selection.height}` : ""}`;
      if (key === previous) {
        pendingKey = "";
        pendingHits = 0;
        return;
      }
      // Linux has no global pointer-button event: wait until the primary selection stays unchanged
      // across consecutive polls, so a drag only looks up once the pointer stops (on release).
      if (key !== pendingKey) {
        pendingKey = key;
        pendingHits = 1;
      } else {
        pendingHits++;
      }
      if (pendingHits < (platform.os === "linux" ? 3 : 1)) return;
      pendingKey = "";
      pendingHits = 0;
      previous = key;
      const current = ++revision;
      word.set(selection.text);
      result.set(null);
      loading.set(true);
      await showPopup(selection, current);
      if (!active || current !== revision) return;
      const entries = await lookup(selection.text);
      if (active && current === revision) {
        result.set(entries[0] ?? null);
        if (entries.length) state.recordHistory(selection.text);
      }
    } catch (error) {
      console.warn("Selection lookup failed", error);
      if (active) result.set(null);
    } finally {
      reading = false;
      loading.set(false);
    }
  }

  effect(() => {
    active = enabled();
    if (!active) {
      ++revision;
      previous = "";
      primed = false;
      pendingKey = "";
      pendingHits = 0;
      untracked(() => state.selectionTrusted.set(false));
      closePopup(() => untracked(() => {
        word.set("");
        result.set(null);
      }));
      return;
    }
    void poll();
    const timer = setInterval(() => void poll(), platform.os === "linux" ? 120 : 600);
    const pressTimer = platform.os === "linux" ? null : setInterval(async () => {
      if (checkingPress || !Window.get("selection-lookup")) return;
      checkingPress = true;
      try {
        if (await Selection.takeOutsidePress() && active) closePopup();
      } catch (error) {
        console.warn("Selection panel click monitor failed", error);
      } finally {
        checkingPress = false;
      }
    }, 100);
    return () => {
      active = false;
      clearInterval(timer);
      if (pressTimer) clearInterval(pressTimer);
      stopPressWatch();
    };
  });
}
