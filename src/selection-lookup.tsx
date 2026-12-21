import { Selection } from "cozydict-native";
import { computed, effect, Scroll, signal, Text, token, untracked, View } from "nsh";
import { displays, Window } from "nsh/desktop";
import { lookup, translate, type Entry } from "./dictionary";
import type { DictionaryState } from "./state";
import { Button, Note } from "./ui";

type SelectedText = { text: string; pid: number; x: number; y: number; width?: number; height?: number;
  monitor?: { name: string; scale: number; nativeX: number; nativeY: number; width: number; height: number; primary: boolean } };
const popupWidth = 360;
const popupHeight = 240;

/** Watches only while enabled and records successful lookups in history. */
export function startSelectionLookup(state: DictionaryState) {
  const word = signal("");
  const result = signal<Entry | null>(null);
  const loading = signal(false);
  const enabled = computed(() => state.preferencesReady() && state.data().selectionLookup);
  let previous = "";
  let revision = 0;
  let reading = false;
  let active = false;
  let checkingPress = false;

  function stopPressWatch() {
    void Selection.stopOutsidePress().catch((error) => console.warn("Unable to stop selection panel click monitor", error));
  }

  function closePopup() {
    Window.get("selection-lookup")?.close();
    stopPressWatch();
  }

  function Popup() {
    return <View class="flex-1 gap-3 overflow-hidden rounded-(--radius) border p-4" style={{ backgroundColor: token("card"), borderColor: token("border") }}>
      <View class="flex-row items-center justify-between gap-2">
        <Text role="header" class="min-w-0 flex-1 text-2xl font-bold" style={{ color: token("foreground") }}>{word()}</Text>
        <Button label={state.label("selectionClose")} icon="close" iconOnly variant="plain" size="sm"
          onPress={closePopup} />
      </View>
      {result() && <View class="flex-row flex-wrap gap-3">
        {(result()!.ipaUs || result()!.senses.find((sense) => sense.ipaUs)?.ipaUs) && <Text testID="selection-ipa-us" class="text-sm" style={{ color: token("muted-foreground") }}>
          {`${state.label("us")} /${result()!.ipaUs || result()!.senses.find((sense) => sense.ipaUs)?.ipaUs}/`}
        </Text>}
        {(result()!.ipaUk || result()!.senses.find((sense) => sense.ipaUk)?.ipaUk) && <Text testID="selection-ipa-uk" class="text-sm" style={{ color: token("muted-foreground") }}>
          {`${state.label("uk")} /${result()!.ipaUk || result()!.senses.find((sense) => sense.ipaUk)?.ipaUk}/`}
        </Text>}
      </View>}
      <Scroll class="min-h-0 flex-1">
        {loading() ? <Note text={state.label("selectionLoading")} /> : result()
          ? <View class="gap-2">
              {result()!.senses.map((sense) => <View class="gap-1">
                {translate(sense, state.variant()) && <Text class="text-base font-medium" style={{ color: token("foreground"), fontFamily: state.data().readingFont || "system-ui" }}>{translate(sense, state.variant())}</Text>}
                {sense.en && <Text class="text-sm" style={{ color: token("muted-foreground"), fontFamily: state.data().readingFont || "system-ui" }}>{sense.en}</Text>}
              </View>)}
            </View>
          : <Note text={state.label("selectionNotFound")} />}
      </Scroll>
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
    const area = chosen?.visibleBounds;
    const selectionX = selection.x + (monitor ? chosen?.bounds.origin.x ?? 0 : 0);
    const selectionY = selection.y + (monitor ? chosen?.bounds.origin.y ?? 0 : 0);
    const x = area ? Math.max(area.origin.x, Math.min(selectionX, area.origin.x + area.size.width - popupWidth)) : selectionX;
    const below = selectionY + (selection.height ?? 0) + 8;
    const above = selectionY - popupHeight - 8;
    const desiredY = area && below + popupHeight > area.origin.y + area.size.height ? above : below;
    const y = area ? Math.max(area.origin.y, Math.min(desiredY, area.origin.y + area.size.height - popupHeight)) : desiredY;
    const watchX = monitor && chosen ? monitor.nativeX + (x - chosen.bounds.origin.x) * monitor.scale : x;
    const watchY = monitor && chosen ? monitor.nativeY + (y - chosen.bounds.origin.y) * monitor.scale : y;
    const watchScale = monitor?.scale ?? 1;
    await Selection.watchOutsidePress(watchX, watchY, popupWidth * watchScale, popupHeight * watchScale)
      .catch((error) => console.warn("Unable to start selection panel click monitor", error));
    if (!active || generation !== revision) {
      stopPressWatch();
      return;
    }
    const existing = Window.get("selection-lookup");
    if (existing) {
      existing.setBounds({ origin: { x, y } });
      existing.show();
    } else {
      Window.open(Popup, { id: "selection-lookup", kind: "panel", level: "floating", defaultSize: { width: popupWidth, height: popupHeight },
        defaultPosition: { x, y }, focusable: false, activate: false, resizable: false, frame: "none", transparent: true, shadow: true })
        .on("close", stopPressWatch);
    }
  }

  async function poll() {
    if (!active || reading) return;
    reading = true;
    const generation = revision;
    try {
      const trusted = await Selection.trusted();
      if (!active || generation !== revision) return;
      state.selectionTrusted.set(trusted);
      if (!trusted) {
        previous = "";
        word.set("");
        result.set(null);
        closePopup();
        return;
      }
      const modifier = state.data().selectionModifier;
      const value = await Selection.read(modifier);
      if (!active || generation !== revision || modifier !== state.data().selectionModifier) return;
      if (!value) { previous = ""; return; }
      const selection = JSON.parse(value) as SelectedText;
      const key = `${modifier}:${selection.pid}:${selection.text}${selection.height ? `:${selection.x}:${selection.y}:${selection.width}:${selection.height}` : ""}`;
      if (key === previous) return;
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
      untracked(() => {
        word.set("");
        result.set(null);
        state.selectionTrusted.set(false);
      });
      closePopup();
      return;
    }
    void poll();
    const timer = setInterval(() => void poll(), 600);
    const pressTimer = setInterval(async () => {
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
      clearInterval(pressTimer);
      stopPressWatch();
    };
  });
}
