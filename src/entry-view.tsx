import { Scroll, Text, View } from "nsh";
import { translate, type Accent, type Entry, type Sense } from "./dictionary";
import type { DictionaryState, Label } from "./state";
import { Action, Heading, Note, Rule, colors, serif } from "./ui";

type DetailProps = { entry: Entry; state: DictionaryState; label: Label };

function layerName(layer: Entry["layer"], t: Label): string {
  switch (layer) {
    case "core": return t("主词典", "主詞典");
    case "inflection": return t("词形还原", "詞形還原");
    case "phrase": return t("短语", "片語");
    case "proper": return t("专名", "專名");
    case "collocation": return t("搭配");
    case "gloss": return t("简释", "簡釋");
  }
}

function SpeechButton(props: DetailProps & { accent: Accent; ipa?: string | null }) {
  const { state, label: t } = props;
  const caption = () => props.ipa
    ? `${props.accent === "en-US" ? t("美") : t("英")} /${props.ipa}/`
    : t("发音", "發音");
  return <Action
    testID={`speak-${props.accent}`}
    label={state.speaking() === props.accent ? t("播放中") : caption()}
    icon="volume"
    tone="chip"
    disabled={state.speaking() !== null}
    onPress={() => void state.speak(props.entry.word, props.accent)}
  />;
}

function EntryTitle(props: DetailProps) {
  const { state, label: t } = props;
  const favorite = () => state.data().favorites.some(({ id }) => id === props.entry.id);
  return <View class="gap-4">
    <View class="flex-row flex-wrap items-start justify-between gap-x-4 gap-y-2">
      <Text testID="entry-title" role="header" class="max-w-full shrink text-[54px] leading-[63px] font-semibold"
        style={{ color: colors.ink, fontFamily: serif }}>{props.entry.word}</Text>
      <Action
        class="mt-3"
        testID="favorite-word"
        label={favorite() ? t("已收藏") : t("收藏")}
        icon={favorite() ? "check" : "bookmark"}
        tone={favorite() ? "chip" : "quiet"}
        selected={favorite()}
        onPress={state.toggleFavorite}
      />
    </View>
    {props.entry.layer === "inflection" &&
      <Note text={`「${state.term()}」${t("的原形")}`} />}
    <View class="flex-row flex-wrap items-center gap-2">
      {(props.entry.ipaUs || !props.entry.ipaUk) && <SpeechButton {...props} accent="en-US" ipa={props.entry.ipaUs} />}
      {props.entry.ipaUk && <SpeechButton {...props} accent="en-GB" ipa={props.entry.ipaUk} />}
    </View>
    {state.speechError() && <Note warning text={t("发音失败。请检查系统是否安装了对应的英语语音。", "發音失敗。請檢查系統是否安裝了對應的英語語音。")} />}
  </View>;
}

function Related(props: { words: string[]; label: string; open: (word: string) => void }) {
  return <View class="gap-2">
    <Text class="text-xs font-medium" style={{ color: colors.muted }}>{props.label}</Text>
    <View class="flex-row flex-wrap gap-2">
      {props.words.map((word) =>
        <Action label={word} tone="chip" onPress={() => props.open(word)} />)}
    </View>
  </View>;
}

function SenseView(props: { sense: Sense; index: number; state: DictionaryState; label: Label }) {
  const { state, label: t } = props;
  const chinese = () => translate(props.sense, state.variant());
  return <View class="flex-row gap-4">
    <Text class="mt-1 w-6 text-xs tabular-nums" style={{ color: colors.muted }}>
      {String(props.index + 1).padStart(2, "0")}
    </Text>
    <View class="min-w-0 flex-1 gap-3" style={{ userSelect: "text" }}>
      <View class="gap-1.5">
        {Boolean(props.sense.pos) && <Text class="text-sm font-semibold" style={{ color: colors.accent }}>{props.sense.pos}</Text>}
        {Boolean(props.sense.en) && <Text class="text-lg leading-7" style={{ color: colors.ink }}>{props.sense.en}</Text>}
        {Boolean(chinese()) && <Text class="text-base leading-7" style={{ color: colors.muted }}>{chinese()}</Text>}
      </View>
      {props.sense.examples.length > 0 && <View class="gap-2 border-l-2 pl-4 py-1" style={{ borderColor: colors.focus }}>
        <Text class="text-xs font-medium" style={{ color: colors.accent }}>{t("例句")}</Text>
        {props.sense.examples.map((example) => <View class="gap-1">
          <Text class="text-[15px] leading-6" style={{ color: colors.ink }}>{example.en}</Text>
          {Boolean(translate(example, state.variant())) &&
            <Text class="text-sm leading-6" style={{ color: colors.muted }}>{translate(example, state.variant())}</Text>}
        </View>)}
      </View>}
      {props.sense.synonyms.length > 0 && <Related words={props.sense.synonyms} label={t("同义词", "同義詞")} open={state.openWord} />}
      {props.sense.antonyms.length > 0 && <Related words={props.sense.antonyms} label={t("反义词", "反義詞")} open={state.openWord} />}
    </View>
  </View>;
}

function EntryFacts(props: DetailProps) {
  const { state, label: t } = props;
  return <View class="w-[198px] shrink-0 gap-4 self-start rounded-xl border p-4" style={{ backgroundColor: colors.aside, borderColor: colors.rule }}>
    <Heading text={t("词条信息", "詞條資訊")} />
    <View class="gap-2.5">
      <Fact name={t("收录类型", "收錄類型")} value={layerName(props.entry.layer, t)} />
      {props.entry.level && <Fact name={t("CEFR 估计", "CEFR 估計")} value={props.entry.level} />}
      {props.entry.syllables && <Fact name={t("音节", "音節")} value={props.entry.syllables} />}
    </View>
    {props.entry.layer === "gloss" && <Note text={t("冷僻词简释，仅供参考。", "冷僻詞簡釋，僅供參考。")} />}
    {props.entry.collocations.length > 0 && <>
      <Rule />
      <Heading text={t("常见搭配", "常見搭配")} />
      <View class="gap-2">
        {props.entry.collocations.map((item) => <View class="gap-0.5">
          <Action label={item.word} class="self-start" onPress={() => void state.openWord(item.word)} />
          <Text class="px-3 text-sm leading-5" style={{ color: colors.muted }}>{translate(item, state.variant())}</Text>
        </View>)}
      </View>
    </>}
  </View>;
}

function Fact(props: { name: string; value: string }) {
  return <View class="flex-row flex-wrap justify-between gap-x-3 gap-y-1">
    <Text class="text-sm" style={{ color: colors.muted }}>{props.name}</Text>
    <Text class="text-sm font-medium" style={{ color: colors.ink }}>{props.value}</Text>
  </View>;
}

export function EntryView(props: DetailProps) {
  const { state, label: t } = props;
  return <Scroll class="min-h-0 flex-1" testID="word-scroll">
    <View class="mx-auto w-full max-w-[1100px] flex-row items-start gap-6 px-7 pt-6 pb-12">
      <View class="min-w-0 flex-1 gap-6">
        {state.entries().length > 1 && <View class="flex-row flex-wrap gap-2">
          {state.entries().map((entry, index) => <Action
            label={`${entry.word} (${layerName(entry.layer, t)})`}
            tone="chip" selected={state.selected() === index} onPress={() => state.selected.set(index)} />)}
        </View>}
        <EntryTitle {...props} />
        <Rule />
        <Heading text={t("释义", "釋義")} />
        {props.entry.senses.length > 0
          ? props.entry.senses.map((sense, index) => <SenseView sense={sense} index={index} state={state} label={t} />)
          : <Note text={t("该词条暂无释义。", "這個詞條暫無釋義。")} />}
      </View>
      <EntryFacts {...props} />
    </View>
  </Scroll>;
}
