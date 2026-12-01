import { Selection } from "lexicon-native";
import { appInfo, openUrl, platform, Scroll, Text, token, View } from "nsh";
import { promptForUpdate, shellInfo } from "nsh/updater";
import type { JSX } from "nsh/jsx-runtime";
import type { DictionaryState, Label } from "./state";
import { Button, Icon, IconChoice, Note, PressRow, Rule, Section, Segment, Segmented } from "./ui";

type PageProps = { state: DictionaryState; label: Label };

function PageTitle(props: { text: string }) {
  return <Text role="header" class="text-4xl font-bold tracking-tight" style={{ color: token("foreground") }}>{props.text}</Text>;
}

function PageBody(props: { children?: JSX.Element }) {
  return <Scroll class="min-h-0 flex-1">
    <View class="w-full max-w-3xl gap-6 px-6 pt-8 pb-12 lg:px-8">{props.children}</View>
  </Scroll>;
}

function WordRow(props: { word: string; onPress: () => void }) {
  return <View class="gap-0">
    <PressRow label={props.word} onPress={props.onPress} class="flex-row items-center justify-between px-3 py-2.5">
      <Text class="min-w-0 text-base font-medium" style={{ color: token("foreground") }}>{props.word}</Text>
      <Icon name="arrow" color="muted-foreground" />
    </PressRow>
    <Rule />
  </View>;
}

function Library(props: PageProps & { history?: boolean }) {
  const { state, label: t } = props;
  return <PageBody>
    <PageTitle text={props.history ? t("historyTitle") : t("favoritesTitle")} />
    {props.history
      ? state.data().history.length > 0
        ? state.data().history.map((word) => <WordRow word={word} onPress={() => void state.openWord(word)} />)
        : <Note text={t("historyEmpty")} />
      : state.data().favorites.length > 0
        ? state.data().favorites.map((entry) => <WordRow word={entry.word} onPress={() => void state.openWord(entry.query, entry.id)} />)
        : <Note text={t("favoritesEmpty")} />}
  </PageBody>;
}

function Settings(props: PageProps) {
  const { state, label: t } = props;
  const info = appInfo();
  const updateConfigured = !info.development && shellInfo().version != null;
  return <PageBody>
    <PageTitle text={t("settingsTitle")} />
    {platform.os === "macos" && <>
      <View class="gap-3">
        <Section text={t("selectionLookup")} />
        <Note text={t("selectionNote")} />
        <Segmented>
          <Segment testID="selection-on" label={t("selectionEnable")} selected={state.data().selectionLookup}
            onPress={() => { Selection.requestPermission(); state.setSelectionLookup(true); }} />
          <Segment testID="selection-off" label={t("selectionDisable")} selected={!state.data().selectionLookup}
            onPress={() => state.setSelectionLookup(false)} />
        </Segmented>
        {state.data().selectionLookup && !state.selectionTrusted() && <Note warning text={t("selectionPermission")} />}
      </View>
      <Rule />
      <View class="gap-3">
        <Section text={t("menuBarIcon")} />
        <Note text={t("menuBarNote")} />
        <Segmented>
          <Segment testID="menu-bar-show" label={t("show")} selected={state.data().showMenuBarIcon}
            onPress={() => state.setMenuBarIcon(true)} />
          <Segment testID="menu-bar-hide" label={t("hide")} selected={!state.data().showMenuBarIcon}
            onPress={() => state.setMenuBarIcon(false)} />
        </Segmented>
      </View>
      <Rule />
    </>}
    <View class="gap-3">
      <Section text={t("sidebarIcon")} />
      <Note text={t("sidebarIconNote")} />
      <View class="flex-row flex-wrap gap-2">
        {([
          { id: "orange", label: "iconOrange" },
          { id: "gray", label: "iconGray" },
          { id: "siamese", label: "iconSiamese" },
          { id: "white", label: "iconWhite" },
        ] as const).map((item) => <IconChoice image={item.id} label={t(item.label)} testID={`sidebar-icon-${item.id}`}
          selected={state.data().sidebarIcon === item.id} onPress={() => state.setSidebarIcon(item.id)} />)}
      </View>
    </View>
    <Rule />
    <View class="gap-3">
      <Section text={t("theme")} />
      <Note text={t("themeNote")} />
      <Segmented>
        {(["light", "dark", "system"] as const).map((theme) => <Segment
          testID={`theme-${theme}`}
          label={t(theme === "light" ? "themeLight" : theme === "dark" ? "themeDark" : "themeSystem")}
          selected={state.theme() === theme}
          onPress={() => state.setTheme(theme)}
        />)}
      </Segmented>
    </View>
    <Rule />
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
    <View class="gap-2">
      <Section text={t("dictionaryData")} />
      <Note text="open-learner-dict v0.10.0 · greypapl · CC BY-SA 4.0" />
      <View class="flex-row flex-wrap gap-2">
        <Button variant="secondary" label={t("source")}
          onPress={() => void openUrl("https://github.com/greypapl/open-learner-dict/releases/tag/v0.10.0")} />
        <Button variant="secondary" label={t("license")}
          onPress={() => void openUrl("https://creativecommons.org/licenses/by-sa/4.0/")} />
      </View>
    </View>
    <Rule />
    <View class="gap-2">
      <Section text={t("appUpdates")} />
      {info.version && <Note text={`Cozydict ${info.version}`} />}
      {!updateConfigured && <Note text={t(info.development ? "updatesDevelopment" : "updatesUnconfigured")} />}
      <Button testID="check-updates" variant="secondary" class="self-start" label={t("checkUpdates")}
        disabled={!updateConfigured}
        onPress={() => void promptForUpdate({ locale: state.language() === "hant" ? "zh-TW" : state.language() })} />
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
