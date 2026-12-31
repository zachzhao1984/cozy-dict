import { Scroll, Text, token, View } from "nsh";
import { partOfSpeech, sentence } from "./copy";
import { translate, type Accent, type Entry, type InflectionKind, type RelatedEntry, type Sense, type Variant } from "./dictionary";
import type { DictionaryState, Label } from "./state";
import { Button, FavoriteButton, GrammarTag, Label as FieldLabel, LevelTag, Note, PressRow, Section, SenseNumber, Surface, TabBar, TabItem } from "./ui";

type DetailProps = { entry: Entry; state: DictionaryState; label: Label;
  routes?: Entry[]; selectedRoute?: number; onSelectRoute?: (index: number) => void;
  selectedPart?: number; onSelectPart?: (index: number) => void;
  term?: string; favorite?: boolean; onToggleFavorite?: () => void; };
type SenseGroup = { pos: string | null; senses: Sense[] };

function groupSenses(senses: Sense[]): SenseGroup[] {
  const groups: SenseGroup[] = [];
  for (const sense of senses) {
    const pos = sense.pos?.trim().toLowerCase().replace(/\.$/, "") || null;
    let group = groups.find((item) => item.pos === pos);
    if (!group) {
      group = { pos, senses: [] };
      groups.push(group);
    }
    group.senses.push(sense);
  }
  return groups;
}

function groupIpa(group: SenseGroup | undefined, accent: "ipaUs" | "ipaUk", fallback: string | null): string | null {
  const values = [...new Set((group?.senses ?? []).map((sense) => sense[accent]).filter((value): value is string => Boolean(value)))];
  return values.length ? values.join("/ · /") : fallback;
}

const inflectionLabels = [
  ["plural", "inflectionPlural"],
  ["third_person", "inflectionThirdPerson"],
  ["past", "inflectionPast"],
  ["past_participle", "inflectionPastParticiple"],
  ["present_participle", "inflectionPresentParticiple"],
  ["comparative", "inflectionComparative"],
  ["superlative", "inflectionSuperlative"],
] as const satisfies readonly (readonly [InflectionKind, Parameters<Label>[0]])[];

const examLabels = {
  zk: "examZk", gk: "examGk", cet4: "examCet4", cet6: "examCet6", ky: "examKy",
} as const;

const layerKeys = {
  core: "layerCore",
  inflection: "layerInflection",
  phrase: "layerPhrase",
  proper: "layerProper",
  collocation: "layerCollocation",
  gloss: "layerGloss",
} as const;

/** A sentence of the entry's examples, its headword emphasized the way the entry is. */
function Sentence(props: { text: string; word: string; font: string }) {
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
  return <Text class="text-base leading-6" style={{ color: token("foreground"), fontFamily: props.font || "system-ui" }}>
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
    disabled={state.speaking() !== null || state.exampleSpeaking() !== null}
    onPress={() => void state.speak(props.entry.word, props.accent)}
  />;
}

function EntryHead(props: DetailProps & { group: () => SenseGroup | undefined }) {
  const { state, label: t } = props;
  const ipaUs = () => groupIpa(props.group(), "ipaUs", props.entry.ipaUs);
  const ipaUk = () => groupIpa(props.group(), "ipaUk", props.entry.ipaUk);
  const favorite = () => props.favorite ?? state.data().favorites.some(({ id }) => id === props.entry.id);
  const toggleFavorite = () => props.onToggleFavorite ? props.onToggleFavorite() : state.toggleFavorite();
  return <View class="gap-1">
    <View class="min-w-0 flex-row flex-wrap items-center gap-x-3 gap-y-1">
      <Text testID="entry-title" role="header" class="min-w-0 shrink text-6xl font-bold tracking-tighter"
        style={{ color: token("foreground"), lineHeight: 76 }}>{props.entry.word}</Text>
      <FavoriteButton selected={favorite()} label={favorite() ? t("favorited") : t("favorite")}
        onPress={toggleFavorite} />
    </View>
    {props.entry.layer === "inflection" && <Note text={sentence("baseForm", props.term ?? state.term(), state.language())} />}
    <View class="mt-2 flex-row flex-wrap items-center gap-2">
      {(ipaUs() || !ipaUk()) && <SpeechChip {...props} accent="en-US" ipa={ipaUs()} />}
      {ipaUk() && <SpeechChip {...props} accent="en-GB" ipa={ipaUk()} />}
      {props.entry.level && <LevelTag kind="level" text={props.entry.level} />}
      {props.entry.examTags.map((tag) => {
        const kind = tag as keyof typeof examLabels;
        return examLabels[kind] ? <LevelTag kind={kind} text={t(examLabels[kind])} /> : null;
      })}
    </View>
    {state.speechError() && <Note warning class="mt-1" text={t("speechError")} />}
  </View>;
}

function Inflections(props: DetailProps) {
  const forms = () => inflectionLabels.filter(([kind]) => Boolean(props.entry.inflections[kind]));
  return <>
    {forms().length > 0 && <View testID="inflections" class="mt-6 flex-row flex-wrap gap-x-4 gap-y-1">
      {forms().map(([kind, label]) => <Text class="text-sm leading-6" style={{ color: token("muted-foreground") }}>
        {`${props.entry.inflections[kind]} · ${props.label(label)}`}
      </Text>)}
    </View>}
  </>;
}

function SenseTabs(props: DetailProps & { groups: SenseGroup[] }) {
  const { state, label: t } = props;
  const selectedPart = () => props.selectedPart ?? state.selectedPart();
  const selectPart = (index: number) => props.onSelectPart ? props.onSelectPart(index) : state.selectedPart.set(index);
  return <View class="mt-7">
    <TabBar label={t("meanings")}>
      {props.groups.map((group, index) => <TabItem
        label={group.pos ? partOfSpeech(group.pos, state.language()) : t("otherPartOfSpeech")}
        selected={selectedPart() === index}
        onPress={() => selectPart(index)}
      >
        <View class="min-w-0 flex-row flex-wrap items-center gap-x-2">
          <Text class="text-base font-semibold group-selected:text-primary" style={{ color: token("foreground") }}>
            {group.pos ? partOfSpeech(group.pos, state.language()) : t("otherPartOfSpeech")}
          </Text>
          {groupIpa(group, "ipaUs", props.entry.ipaUs) && <Text class="text-xs leading-5" style={{ color: token("muted-foreground") }}>
            {`${t("us")} /${groupIpa(group, "ipaUs", props.entry.ipaUs)}/`}
          </Text>}
          {groupIpa(group, "ipaUk", props.entry.ipaUk) && <Text class="text-xs leading-5" style={{ color: token("muted-foreground") }}>
            {`${t("uk")} /${groupIpa(group, "ipaUk", props.entry.ipaUk)}/`}
          </Text>}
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

function SensePanel(props: DetailProps & { sense: Sense; number: number }) {
  const { state, label: t } = props;
  const chinese = () => translate(props.sense, state.variant());
  return <Surface class="gap-6 p-5">
    <View class="min-w-0 flex-row items-start gap-3">
      <View class="min-w-0 flex-1 gap-1.5">
        {chinese() && <View class="min-w-0 flex-row items-start gap-2">
          {props.sense.grammarTag && <GrammarTag text={props.sense.grammarTag} />}
          <Text class="min-w-0 flex-1 text-base leading-7" style={{ color: token("muted-foreground"), fontFamily: state.data().readingFont || "system-ui" }}>{chinese()}</Text>
        </View>}
        {props.sense.en && <Text class="text-base leading-7" style={{ color: token("muted-foreground"), fontFamily: state.data().readingFont || "system-ui" }}>{props.sense.en}</Text>}
      </View>
      <SenseNumber number={props.number} />
    </View>
    {props.sense.examples.length > 0 && <View class="gap-2">
      <FieldLabel text={t("examples")} />
      {props.sense.examples.map((example, index) => <Surface tone="wash" class="flex-row items-start gap-3 px-4 py-3.5">
        <Text class="text-4xl font-bold leading-9" style={{ color: token("primary"), fontFamily: token("font-quote") || "Georgia" }}>“</Text>
        <View class="min-w-0 flex-1 gap-0.5">
          <Sentence text={example.en} word={props.entry.word} font={state.data().readingFont} />
          {translate(example, state.variant()) &&
            <Text class="text-sm leading-6" style={{ color: token("muted-foreground"), fontFamily: state.data().readingFont || "system-ui" }}>{translate(example, state.variant())}</Text>}
          {state.exampleSpeechError() === example.en && <Note warning text={t("exampleSpeechError")} />}
        </View>
        <Button testID={`speak-example-${props.number}-${index}`} icon="sound" iconOnly variant="plain" size="sm"
          label={`${state.exampleSpeaking() === example.en ? t("playing") : t("playExample")}: ${example.en}`}
          disabled={state.speaking() !== null || state.exampleSpeaking() !== null}
          onPress={() => void state.speakExample(example.en)} />
      </Surface>)}
    </View>}
    {(props.sense.synonyms.length > 0 || props.sense.antonyms.length > 0) &&
      <View class="flex-col gap-5 border-t pt-4 md:flex-row md:gap-6" style={{ borderColor: token("border") }}>
        {props.sense.synonyms.length > 0 && <RelationChips words={props.sense.synonyms} label={t("synonyms")} open={state.openWord} />}
        {props.sense.antonyms.length > 0 && <RelationChips words={props.sense.antonyms} label={t("antonyms")} open={state.openWord} />}
      </View>}
  </Surface>;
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
    {props.entry.wordFamily.length > 0 && <Surface class="min-w-44 flex-1 gap-1 px-3.5 py-3 lg:w-full lg:flex-none">
      <Section text={t("wordFamily")} />
      {props.entry.wordFamily.map((item, index) => <View class={index > 0 ? "border-t pt-1.5" : ""} style={{ borderColor: token("border") }}>
        {item.available
          ? <PressRow label={item.word} onPress={() => void state.openWord(item.word)}>
            <Text class="text-sm font-semibold" style={{ color: token("primary") }}>{item.word}</Text>
          </PressRow>
          : <Text class="px-2 py-1.5 text-sm" style={{ color: token("muted-foreground") }}>{item.word}</Text>}
      </View>)}
    </Surface>}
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
  const groups = () => groupSenses(props.entry.senses);
  const selectedPart = () => props.selectedPart ?? state.selectedPart();
  const group = () => groups()[selectedPart()] ?? groups()[0];
  const routes = () => props.routes ?? state.entries();
  const selectedRoute = () => props.selectedRoute ?? state.selected();
  const selectRoute = (index: number) => props.onSelectRoute ? props.onSelectRoute(index) : state.selectEntry(index);
  return <Scroll class="min-h-0 flex-1" testID="word-scroll">
    <View class="flex-col gap-6 px-6 pt-7 pb-12 lg:flex-row lg:items-start lg:gap-8 lg:px-8">
      <View testID="entry-pane" class="min-w-0 flex-1">
        {routes().length > 1 && <View class="mb-4 flex-row flex-wrap gap-2">
          {routes().map((route, index) => <Button
            label={`${route.word} (${t(layerKeys[route.layer])})`}
            variant="chip"
            selected={selectedRoute() === index}
            onPress={() => selectRoute(index)}
          />)}
        </View>}
        <EntryHead {...props} group={group} />
        <Inflections {...props} />
        {props.entry.senses.length > 0
          ? <>
            <SenseTabs {...props} groups={groups()} />
            <View class="gap-4 pt-6">
              {(group()?.senses ?? []).map((sense, index) => <SensePanel {...props} sense={sense} number={index + 1} />)}
            </View>
          </>
          : <Note class="mt-6" text={t("emptyEntry")} />}
      </View>
      {(props.entry.wordFamily.length > 0 || props.entry.phrases.length > 0 || props.entry.collocations.length > 0 || props.entry.properNames.length > 0) && <RelatedSidebar {...props} />}
    </View>
  </Scroll>;
}
