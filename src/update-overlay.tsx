import { Canvas, Scroll, Text, token, View } from "nsh";
import type { DictionaryState } from "./state";
import type { Updater } from "./updater";
import { Button, Note, Switch } from "./ui";

const copy = {
  en: { title: "Software update", available: "A new version is available", notes: "What's new", later: "Remind me later", skip: "Skip this version", download: "Download update", open: "Open download page", automatic: "Automatically download and install future updates", saving: "Could not save update preferences. Please try again.", downloading: "Downloading update", installing: "Preparing update", ready: "Update downloaded", restart: "Install and restart", onQuit: "Install on quit", staged: "Update will install when you quit.", current: "Cozydict is up to date.", checking: "Checking for updates…", error: "Unable to update. Please try again.", close: "Close", retry: "Try again", unknown: "Downloaded" },
  zh: { title: "软件更新", available: "发现新版本", notes: "更新内容", later: "稍后提醒", skip: "跳过此版本", download: "下载更新", open: "打开下载页面", automatic: "以后自动下载并安装更新", saving: "无法保存更新设置，请重试。", downloading: "正在下载更新", installing: "正在准备更新", ready: "更新已下载", restart: "安装并重新启动", onQuit: "退出时安装", staged: "更新将在退出应用时安装。", current: "Cozydict 已是最新版本。", checking: "正在检查更新…", error: "更新失败，请重试。", close: "关闭", retry: "重试", unknown: "已下载" },
  hant: { title: "軟體更新", available: "發現新版本", notes: "更新內容", later: "稍後提醒", skip: "略過此版本", download: "下載更新", open: "開啟下載頁面", automatic: "以後自動下載並安裝更新", saving: "無法儲存更新設定，請重試。", downloading: "正在下載更新", installing: "正在準備更新", ready: "更新已下載", restart: "安裝並重新啟動", onQuit: "結束時安裝", staged: "更新將在結束應用程式時安裝。", current: "Cozydict 已是最新版本。", checking: "正在檢查更新…", error: "更新失敗，請重試。", close: "關閉", retry: "重試", unknown: "已下載" },
};

export function UpdateOverlay(props: { updater: Updater; state: DictionaryState }) {
  const u = props.updater;
  const t = () => copy[props.state.language()];
  const fraction = () => {
    const { received, total } = u.progress();
    return total && total > 0 ? Math.max(0, Math.min(1, received / total)) : null;
  };
  const progressText = () => {
    const value = fraction();
    return value == null ? `${t().unknown} ${(u.progress().received / 1_000_000).toFixed(1)} MB` : `${Math.round(value * 100)}%`;
  };
  return <>
    {u.stage() !== "idle" && <View testID="update-overlay" class="absolute bottom-4 right-4 w-80 max-w-full gap-3 rounded-xl border p-4"
      style={{ backgroundColor: token("card"), borderColor: token("border") }}>
      {(u.stage() === "downloading" || u.stage() === "installing") ? <View class="flex-row items-center gap-3">
        <View role="progressbar" accessibilityLabel={t()[u.stage() === "downloading" ? "downloading" : "installing"]}
          accessibilityValue={u.stage() === "downloading" && fraction() != null ? { min: 0, max: 100, now: Math.round(fraction()! * 100), text: progressText() } : { text: progressText() }}
          class="size-12 items-center justify-center">
          <Canvas accessible={false} class="absolute left-0 top-0 size-12" draw={(cx) => {
            cx.lineWidth = 4;
            cx.strokeStyle = token("border") as string;
            cx.beginPath(); cx.arc(24, 24, 19, 0, Math.PI * 2); cx.stroke();
            const value = fraction();
            if (value != null) {
              cx.strokeStyle = token("primary") as string;
              cx.lineCap = "round";
              cx.beginPath(); cx.arc(24, 24, 19, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * value); cx.stroke();
            }
          }} />
        </View>
        <View class="min-w-0 flex-1 gap-1">
          <Text class="text-sm font-semibold text-foreground">{u.stage() === "downloading" ? t().downloading : t().installing}</Text>
          {u.stage() === "downloading" && <Text testID="update-progress" class="text-sm text-muted-foreground">{progressText()}</Text>}
        </View>
      </View> : <>
        <Text class="text-base font-semibold text-foreground">{t().title}</Text>
        {u.stage() === "checking" && <Note text={t().checking} />}
        {u.stage() === "available" && <>
          <Text class="text-sm font-medium text-foreground">{t().available} · {u.update()?.version}</Text>
          {u.update()?.notes && <Scroll class="max-h-36"><Text class="text-sm leading-6 text-muted-foreground">{u.update()?.notes}</Text></Scroll>}
          {u.update()?.canInstall && <Switch testID="update-automatic" label={t().automatic} checked={u.automatic()} disabled={u.saving()} onChange={(value) => void u.setAutomatic(value)} />}
          {u.preferenceError() && <Note warning text={t().saving} />}
          <View class="flex-row flex-wrap gap-2">
            <Button testID="update-download" variant="primary" label={u.update()?.canInstall ? t().download : t().open} disabled={u.saving()} onPress={() => void u.begin()} />
            <Button testID="update-later" variant="secondary" label={t().later} disabled={u.saving()} onPress={u.dismiss} />
            <Button testID="update-skip" variant="plain" label={t().skip} disabled={u.saving()} onPress={() => void u.skip()} />
          </View>
        </>}
        {u.stage() === "ready" && <>
          <Note text={t().ready} />
          <View class="flex-row flex-wrap gap-2">
            <Button testID="update-restart" variant="primary" label={t().restart} onPress={() => void u.install(true)} />
            <Button testID="update-on-quit" variant="secondary" label={t().onQuit} onPress={() => void u.install(false)} />
          </View>
        </>}
        {(u.stage() === "staged" || u.stage() === "current" || u.stage() === "error") && <>
          <Note warning={u.stage() === "error"} text={u.stage() === "staged" ? t().staged : u.stage() === "current" ? t().current : t().error} />
          <View class="flex-row gap-2">
            {u.stage() === "error" && <Button testID="update-retry" variant="secondary" label={t().retry} onPress={() => void u.check(props.state.language() === "hant" ? "zh-TW" : props.state.language())} />}
            <Button testID="update-close" variant="plain" label={t().close} onPress={u.dismiss} />
          </View>
        </>}
      </>}
    </View>}
  </>;
}
