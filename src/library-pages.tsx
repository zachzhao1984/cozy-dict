import { openUrl, Scroll, Text, View } from "nsh";
import type { JSX } from "nsh/jsx-runtime";
import type { DictionaryState, Label } from "./state";
import { Action, colors, Heading, Note, Rule, serif } from "./ui";

type PageProps = { state: DictionaryState; label: Label };

function PageTitle(props: { text: string }) {
  return <Text role="header" class="text-4xl font-semibold" style={{ color: colors.ink, fontFamily: serif }}>{props.text}</Text>;
}

function PageBody(props: { children: JSX.Element }) {
  return <Scroll class="flex-1">
    <View class="mx-auto w-full max-w-[780px] gap-6 px-8 pt-9 pb-12">{props.children}</View>
  </Scroll>;
}

function WordRow(props: { word: string; onPress: () => void }) {
  return <View>
    <Action label={props.word} icon="arrow" class="flex-row-reverse justify-between py-2.5" onPress={props.onPress} />
    <Rule />
  </View>;
}

function Library(props: PageProps & { history?: boolean }) {
  const { state, label: t } = props;
  return <PageBody>
    <PageTitle text={props.history ? t("历史记录", "查詢記錄") : t("收藏")} />
    {props.history
      ? state.data().history.length > 0
        ? <View>{state.data().history.map((word) => <WordRow word={word} onPress={() => void state.openWord(word)} />)}</View>
        : <Note text={t("查过的词会显示在这里。", "查過的單字會顯示在這裡。")} />
      : state.data().favorites.length > 0
        ? <View>{state.data().favorites.map((entry) => <WordRow word={entry.word}
          onPress={() => void state.openWord(entry.query, entry.id)} />)}</View>
        : <Note text={t("收藏的词会显示在这里。", "收藏的單字會顯示在這裡。")} />}
  </PageBody>;
}

function Settings(props: PageProps) {
  const { state, label: t } = props;
  return <PageBody>
    <PageTitle text={t("设置", "設定")} />
    <View class="gap-3">
      <Heading text={t("中文显示", "中文顯示")} />
      <Note text={t("适用于界面、释义及例句译文。", "適用於介面、釋義及例句譯文。")} />
      <View class="flex-row flex-wrap gap-2">
        <Action testID="simplified" label="简体中文" tone="chip" selected={state.variant() === "simplified"}
          icon={state.variant() === "simplified" ? "check" : undefined} onPress={() => state.setVariant("simplified")} />
        <Action testID="traditional" label="繁體中文" tone="chip" selected={state.variant() === "traditional"}
          icon={state.variant() === "traditional" ? "check" : undefined} onPress={() => state.setVariant("traditional")} />
      </View>
    </View>
    <Rule />
    <View class="gap-2">
      <Heading text={t("发音", "發音")} />
      <Note text={t("使用本机英语语音。点击词条的音标按钮可播放美式或英式发音。", "使用本機英語語音。點擊詞條的音標按鈕可播放美式或英式發音。")} />
    </View>
    <Rule />
    <View class="gap-2">
      <Heading text={t("词典数据", "詞典資料")} />
      <Note text="open-learner-dict v0.10.0 · greypapl · CC BY-SA 4.0" />
      <View class="flex-row flex-wrap gap-2">
        <Action label={t("数据来源", "資料來源")} onPress={() => void openUrl("https://github.com/greypapl/open-learner-dict/releases/tag/v0.10.0")} />
        <Action label={t("数据许可", "資料授權")} onPress={() => void openUrl("https://creativecommons.org/licenses/by-sa/4.0/")} />
      </View>
    </View>
  </PageBody>;
}

export function LibraryPage(props: PageProps) {
  return <>
    {props.state.page() === "history" && <Library {...props} history />}
    {props.state.page() === "favorites" && <Library {...props} />}
    {props.state.page() === "settings" && <Settings {...props} />}
  </>;
}
