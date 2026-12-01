import { Scroll, Text, token, View } from "nsh";
import { partOfSpeech, sentence } from "./copy";
import { translate, type Accent, type Entry, type RelatedEntry, type Sense, type Variant } from "./dictionary";
import type { DictionaryState, Label } from "./state";
import { Button, Label as FieldLabel, Note, PressRow, Section, Surface, TabBar, TabItem } from "./ui";

type DetailProps = { entry: Entry; state: DictionaryState; label: Label };

const layerKeys = {
  core: "layerCore",
  inflection: "layerInflection",
  phrase: "layerPhrase",
  proper: "layerProper",
  collocation: "layerCollocation",
  gloss: "layerGloss",
} as const;

/** A tab's short name: the first one or two glosses of the sense, in the definition language. */
function senseName(sense: Sense, variant: Variant): string {
  const zh = translate(sense, variant);
  if (zh) {
    const name = zh.split(/[,，、;；]/).map((part) => part.trim()).filter(Boolean).slice(0, 2).join("、");
    return name.length > 14 ? `${name.slice(0, 13)}…` : name;
  }
  const en = sense.en ?? "";
  return en.length > 28 ? `${en.slice(0, 27)}…` : en;
}

/** A sentence of the entry's examples, its headword emphasized the way the entry is. */
function Sentence(props: { text: string; word: string }) {
  const pieces = () => {
    const needle = props.word.toLowerCase();
    const haystack = props.text.toLowerCase();
    if (!needle) return [{ text: props.text, hit: false }];
    const pieces: { text: string; hit: boolean }[] = [];
    let from = 0;
    for (let at = haystack.indexOf(needle); at >= 0; at = haystack.indexOf(needle, from)) {
      if (at > from) pieces.push({ text: props.text.slice(from, at), hit: false });
      pieces.push({ text: props.text.slice(at, at + needle.length), hit: true });
      from = at + needle.length;
    }
    if (from < props.text.length) pieces.push({ text: props.text.slice(from), hit: false });
    return pieces;
  };
  return <Text class="text-lg leading-7" style={{ color: token("foreground") }}>
    {pieces().map((piece) => piece.hit
      ? <Text class="font-bold" style={{ color: token("primary") }}>{piece.text}</Text>
      : piece.text)}
  </Text>;
}

function SpeechChip(props: DetailProps & { accent: Accent; ipa?: string | null }) {
  const { state, label: t } = props;
  const caption = () => props.ipa
    ? `${t(props.accent === "en-US" ? "us" : "uk")} /${props.ipa}/`
    : t("pronounce");
  return <Button
    testID={`speak-${props.accent}`}
    icon="sound"
    variant="chip"
    label={state.speaking() === props.accent ? t("playing") : caption()}
    disabled={state.speaking() !== null}
    onPress={() => void state.speak(props.entry.word, props.accent)}
  />;
}

function EntryHead(props: DetailProps) {
  const { state, label: t } = props;
  const favorite = () => state.data().favorites.some(({ id }) => id === props.entry.id);
  return <View class="gap-1">
    <Text testID="entry-title" role="header" class="min-w-0 text-6xl font-bold tracking-tighter"
      style={{ color: token("foreground"), lineHeight: 76 }}>{props.entry.word}</Text>
    {props.entry.layer === "inflection" && <Note text={sentence("baseForm", state.term(), state.language())} />}
    <View class="mt-2 flex-row flex-wrap items-center gap-2">
      {(props.entry.ipaUs || !props.entry.ipaUk) && <SpeechChip {...props} accent="en-US" ipa={props.entry.ipaUs} />}
      {props.entry.ipaUk && <SpeechChip {...props} accent="en-GB" ipa={props.entry.ipaUk} />}
      <Button
        testID="favorite-word"
        class="transition-colors duration-150 motion-reduce:transition-none"
        variant={favorite() ? "chip" : "secondary"}
        selected={favorite()}
        icon="heart"
        label={favorite() ? t("favorited") : t("favorite")}
        onPress={state.toggleFavorite}
      />
    </View>
    {state.speechError() && <Note warning class="mt-1" text={t("speechError")} />}
  </View>;
}

function SenseTabs(props: DetailProps) {
  const { state, label: t } = props;
  return <View class="mt-7">
    <TabBar label={t("meanings")}>
      {props.entry.senses.map((sense, index) => <TabItem
        label={`${index + 1}. ${senseName(sense, state.variant())}`}
        selected={state.selectedSense() === index}
        onPress={() => state.selectedSense.set(index)}
      >
        <View class="min-w-0 flex-row items-baseline gap-1.5">
          <Text class="w-3.5 shrink-0 text-xs tabular-nums" style={{ color: token("muted-foreground") }}>{index + 1}</Text>
          <View class="min-w-0 flex-1 gap-0.5">
            <Text class="min-w-0 text-base font-semibold group-selected:text-primary" style={{ color: token("foreground") }}>
              {senseName(sense, state.variant())}
            </Text>
            {sense.pos && <Text class="text-xs" style={{ color: token("muted-foreground") }}>
              {partOfSpeech(sense.pos, state.language())}
            </Text>}
          </View>
        </View>
      </TabItem>)}
    </TabBar>
  </View>;
}

function RelationChips(props: { words: string[]; label: string; open: (word: string) => void }) {
  return <View class="min-w-0 flex-1 gap-2">
    <FieldLabel text={props.label} />
    <View class="flex-row flex-wrap gap-1.5">
      {props.words.map((word) => <Button label={word} variant="chip" class="min-h-8 px-2.5" onPress={() => props.open(word)} />)}
    </View>
  </View>;
}

function SensePanel(props: DetailProps & { sense: Sense }) {
  const { state, label: t } = props;
  const chinese = () => translate(props.sense, state.variant());
  return <View class="gap-6 pt-6">
    <View class="gap-1.5">
      <FieldLabel text={t("definition")} />
      {props.sense.en && <Text class="text-2xl font-semibold leading-8 tracking-tight" style={{ color: token("foreground") }}>{props.sense.en}</Text>}
      {chinese() && <Text class="text-base leading-7" style={{ color: token("muted-foreground") }}>{chinese()}</Text>}
    </View>
    {props.sense.examples.length > 0 && <View class="gap-2">
      <FieldLabel text={t("examples")} />
      {props.sense.examples.map((example) => <Surface tone="wash" class="flex-row items-start gap-3 px-4 py-3.5">
        <Text class="text-4xl font-bold leading-9" style={{ color: token("primary"), fontFamily: token("font-quote") }}>“</Text>
        <View class="min-w-0 flex-1 gap-0.5">
          <Sentence text={example.en} word={props.entry.word} />
          {translate(example, state.variant()) &&
            <Text class="text-base leading-6" style={{ color: token("muted-foreground") }}>{translate(example, state.variant())}</Text>}
        </View>
      </Surface>)}
    </View>}
    {(props.sense.synonyms.length > 0 || props.sense.antonyms.length > 0) &&
      <View class="flex-col gap-5 border-t pt-4 md:flex-row md:gap-6" style={{ borderColor: token("border") }}>
        {props.sense.synonyms.length > 0 && <RelationChips words={props.sense.synonyms} label={t("synonyms")} open={state.openWord} />}
        {props.sense.antonyms.length > 0 && <RelationChips words={props.sense.antonyms} label={t("antonyms")} open={state.openWord} />}
      </View>}
  </View>;
}

function RelatedRow(props: { item: RelatedEntry; open: (word: string) => void; variant: Variant }) {
  const chinese = () => translate(props.item, props.variant);
  return <PressRow label={props.item.word} onPress={() => props.open(props.item.query)} class="gap-0">
    <View class="min-w-0 gap-px">
      <Text class="text-sm font-semibold" style={{ color: token("primary") }}>{props.item.word}</Text>
      {chinese() && <Text class="text-xs leading-5" style={{ color: token("muted-foreground") }}>{chinese()}</Text>}
    </View>
  </PressRow>;
}

function RelatedBlock(props: {
  title: string;
  items: RelatedEntry[];
  note?: string;
  open: (word: string) => void;
  variant: Variant;
}) {
  return <Surface class="min-w-44 flex-1 gap-1 px-3.5 py-3 lg:w-full lg:flex-none">
    <View class="flex-row items-baseline justify-between gap-2">
      <Section text={props.title} />
      {props.note && <Text class="text-xs" style={{ color: token("muted-foreground") }}>{props.note}</Text>}
    </View>
    {props.items.map((item, index) => <View class={index > 0 ? "border-t pt-1.5" : ""} style={{ borderColor: token("border") }}>
      <RelatedRow item={item} open={props.open} variant={props.variant} />
    </View>)}
  </Surface>;
}

function RelatedSidebar(props: DetailProps) {
  const { state, label: t } = props;
  return <View testID="related-sidebar" class="flex-row flex-wrap gap-3 lg:w-60 lg:shrink-0 lg:flex-col lg:flex-nowrap lg:pt-1">
    {props.entry.phrases.length > 0 && <RelatedBlock title={t("phraseBlock")} items={props.entry.phrases}
      open={state.openWord} variant={state.variant()} />}
    {props.entry.collocations.length > 0 && <RelatedBlock title={t("collocationBlock")} items={props.entry.collocations}
      open={state.openWord} variant={state.variant()} />}
    {props.entry.properNames.length > 0 && <RelatedBlock title={t("properNameBlock")} items={props.entry.properNames}
      note={t("similarSpelling")} open={state.openWord} variant={state.variant()} />}
  </View>;
}

export function EntryView(props: DetailProps) {
  const { state, label: t } = props;
  const sense = () => props.entry.senses[state.selectedSense()] ?? props.entry.senses[0];
  return <Scroll class="min-h-0 flex-1" testID="word-scroll">
    <View class="flex-col gap-6 px-6 pt-7 pb-12 lg:flex-row lg:items-start lg:gap-8 lg:px-8">
      <View testID="entry-pane" class="min-w-0 flex-1">
        {state.entries().length > 1 && <View class="mb-4 flex-row flex-wrap gap-2">
          {state.entries().map((route, index) => <Button
            label={`${route.word} (${t(layerKeys[route.layer])})`}
            variant="chip"
            selected={state.selected() === index}
            onPress={() => state.selectEntry(index)}
          />)}
        </View>}
        <EntryHead {...props} />
        {props.entry.senses.length > 0
          ? <>
            <SenseTabs {...props} />
            <SensePanel {...props} sense={sense()} />
          </>
          : <Note class="mt-6" text={t("emptyEntry")} />}
      </View>
      {(props.entry.phrases.length > 0 || props.entry.collocations.length > 0 || props.entry.properNames.length > 0) && <RelatedSidebar {...props} />}
    </View>
  </Scroll>;
}
