import { mount, Text, View } from "nsh";
import { Input } from "nsh/base";
import { EntryView } from "./src/entry-view";
import { LibraryPage } from "./src/library-pages";
import { createDictionaryState, type DictionaryState, type Label } from "./src/state";
import { Action, colors, focusRing, Icon, Note, serif } from "./src/ui";

type ScreenProps = { state: DictionaryState; label: Label };

const navigation = [
  { page: "search", icon: "search", zh: "查词", zhHant: "查詞" },
  { page: "history", icon: "clock", zh: "历史记录", zhHant: "查詢記錄" },
  { page: "favorites", icon: "bookmark", zh: "收藏", zhHant: "收藏" },
  { page: "settings", icon: "settings", zh: "设置", zhHant: "設定" },
] as const;

function Sidebar(props: ScreenProps) {
  const { state, label: t } = props;
  return <View class="w-[178px] shrink-0 justify-between px-3.5 pt-7 pb-5" style={{ backgroundColor: colors.dark }}>
    <View class="gap-7">
      <View class="flex-row items-center gap-2.5 px-2">
        <View class="size-8 items-center justify-center rounded-md" style={{ backgroundColor: colors.darkRaised }}>
          <Icon name="book" color={colors.light} size={19} />
        </View>
        <Text role="header" class="text-[23px] font-semibold" style={{ color: colors.light, fontFamily: serif }}>Lexicon</Text>
      </View>
      <View class="gap-1">
        {navigation.map((item) => <Action testID={`nav-${item.page}`} tone="rail"
          label={t(item.zh, item.zhHant)} icon={item.icon} selected={state.page() === item.page}
          onPress={() => state.navigate(item.page)} />)}
      </View>
    </View>
    <View class="border-t px-2 pt-4" style={{ borderColor: colors.darkRaised }}>
      <Text class="text-xs" style={{ color: colors.lightMuted }}>{t("离线英汉词典", "離線英漢詞典")}</Text>
    </View>
  </View>;
}

function SearchBar(props: ScreenProps) {
  const { state, label: t } = props;
  const submit = () => void state.openWord(state.input());
  return <View class="shrink-0 border-b" style={{ borderColor: colors.rule, backgroundColor: colors.surface }}>
    <View class="mx-auto w-full max-w-[1100px] gap-3 px-7 py-4">
      <View class="flex-row items-center gap-3">
        <View class="h-11 min-w-0 flex-1 flex-row items-center gap-2 rounded-lg border px-3" style={{ borderColor: colors.rule, backgroundColor: colors.paper }}>
          <Icon name="search" color={colors.muted} />
          <Input testID="search-input" accessibilityLabel={t("搜索英文单词或短语", "搜尋英文單字或片語")}
            class="h-9 min-w-0 flex-1 text-base" style={{ color: colors.ink }} focusVisibleStyle={focusRing}
            value={state.input()} placeholder={t("输入英文单词或短语", "輸入英文單字或片語")}
            autoCapitalize="none" autoCorrect={false} maxLength={128} submitBehavior="submit"
            onChange={({ value }) => state.changeInput(value)} onSubmit={({ text }) => void state.openWord(text)}
            onKeyDown={({ key }) => { if (key === "Escape") state.clearSuggestions(); }} />
          {Boolean(state.input()) && <Action label={t("清空搜索", "清空搜尋")} icon="close" iconOnly
            class="-mr-1" testID="clear-search" onPress={() => state.changeInput("")} />}
        </View>
        <Action tone="primary" label={t("查词", "查詞")} testID="submit-search"
          disabled={!state.input().trim()} class="h-11 px-5" onPress={submit} />
      </View>
      {state.suggestions().length > 0 && <View class="flex-row flex-wrap gap-1.5" testID="suggestions">
        {state.suggestions().map((word) => <Action label={word} tone="chip"
          onPress={() => void state.openWord(word)} />)}
      </View>}
    </View>
  </View>;
}

function SearchScreen(props: ScreenProps) {
  const { state, label: t } = props;
  return <>
    <SearchBar {...props} />
    {!state.loading() && state.entry() && <EntryView {...props} entry={state.entry()!} />}
    {(state.loading() || !state.entry()) && <View class="mx-auto w-full max-w-[1100px] gap-3 px-7 py-8">
      <Note warning={state.failed()} text={state.loading()
        ? t("正在读取词典…", "正在讀取詞典…")
        : state.failed()
          ? t("词典读取失败。", "詞典讀取失敗。")
          : t(`未找到「${state.term()}」。试试其他拼写或上方的搜索候选。`, `找不到「${state.term()}」。試試其他拼法或上方的搜尋建議。`)} />
      {state.failed() && <Action label={t("重试", "重試")} class="self-start" onPress={() => void state.openWord(state.term())} />}
    </View>}
  </>;
}

function App() {
  const state = createDictionaryState();
  const label: Label = (simplified, traditional = simplified) => state.variant() === "traditional" ? traditional : simplified;
  return <View class="flex-1 flex-row" style={{ backgroundColor: colors.paper }}>
    <Sidebar state={state} label={label} />
    <View class="min-w-0 flex-1">
      {state.storageError() && <View class="border-b px-7 py-2" style={{ borderColor: colors.rule }}>
        <Note warning text={label("本地记录读取或保存失败。", "本機記錄讀取或儲存失敗。")} />
      </View>}
      {state.page() === "search"
        ? <SearchScreen state={state} label={label} />
        : <LibraryPage state={state} label={label} />}
    </View>
  </View>;
}

mount(App);
