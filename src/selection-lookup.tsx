import { Selection } from "cozydict-native";
import { effect, Scroll, signal, Text, token, View } from "nsh";
import { displays, Window } from "nsh/desktop";
import { lookup, translate, type Entry } from "./dictionary";
import type { DictionaryState } from "./state";
import { Button, Note } from "./ui";

type SelectedText = { text: string; pid: number; x: number; y: number; width?: number; height?: number };
const popupWidth = 360;
const popupHeight = 240;

/** Watches only while enabled. Selected text stays in memory and is never saved to history. */
export function startSelectionLookup(state: DictionaryState) {
  const word = signal("");
  const result = signal<Entry | null>(null);
  const loading = signal(false);
  let previous = "";
  let revision = 0;
  let reading = false;
  let active = false;

  function Popup() {
    return <View class="flex-1 gap-3 overflow-hidden rounded-(--radius) border p-4" style={{ backgroundColor: token("card"), borderColor: token("border") }}>
      <View class="flex-row items-center justify-between gap-2">
        <Text role="header" class="min-w-0 flex-1 text-2xl font-bold" style={{ color: token("foreground") }}>{word()}</Text>
        <Button label={state.label("selectionClose")} icon="close" iconOnly variant="plain" size="sm"
          onPress={() => Window.get("selection-lookup")?.close()} />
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

  function showPopup(selection: SelectedText) {
    const display = displays().find((item) => {
      const { origin, size } = item.bounds;
      return selection.x >= origin.x && selection.x < origin.x + size.width && selection.y >= origin.y && selection.y < origin.y + size.height;
    }) ?? displays()[0];
    const area = display?.visibleBounds;
    const x = area ? Math.max(area.origin.x, Math.min(selection.x, area.origin.x + area.size.width - popupWidth)) : selection.x;
    const below = selection.y + (selection.height ?? 0) + 8;
    const above = selection.y - popupHeight - 8;
    const desiredY = area && below + popupHeight > area.origin.y + area.size.height ? above : below;
    const y = area ? Math.max(area.origin.y, Math.min(desiredY, area.origin.y + area.size.height - popupHeight)) : desiredY;
    const existing = Window.get("selection-lookup");
    if (existing) {
      existing.setBounds({ origin: { x, y } });
      existing.show();
    } else {
      Window.open(Popup, { id: "selection-lookup", kind: "panel", level: "floating", defaultSize: { width: popupWidth, height: popupHeight },
        defaultPosition: { x, y }, focusable: false, activate: false, resizable: false, frame: "none", transparent: true, shadow: true });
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
        Window.get("selection-lookup")?.close();
        return;
      }
      const value = await Selection.read();
      if (!active || generation !== revision) return;
      if (!value) { previous = ""; return; }
      const selection = JSON.parse(value) as SelectedText;
      const key = `${selection.pid}:${selection.text}${selection.height ? `:${selection.x}:${selection.y}:${selection.width}:${selection.height}` : ""}`;
      if (key === previous) return;
      previous = key;
      const current = ++revision;
      word.set(selection.text);
      result.set(null);
      loading.set(true);
      showPopup(selection);
      const entries = await lookup(selection.text);
      if (active && current === revision) result.set(entries[0] ?? null);
    } catch {
      if (active) result.set(null);
    } finally {
      reading = false;
      loading.set(false);
    }
  }

  effect(() => {
    active = state.preferencesReady() && state.data().selectionLookup;
    if (!active) {
      ++revision;
      previous = "";
      word.set("");
      result.set(null);
      state.selectionTrusted.set(false);
      Window.get("selection-lookup")?.close();
      return;
    }
    void poll();
    const timer = setInterval(() => void poll(), 600);
    return () => { active = false; clearInterval(timer); };
  });
}
