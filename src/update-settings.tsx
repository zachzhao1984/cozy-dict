import { effect, View } from "nsh";
import type { Label } from "./state";
import type { Updater } from "./updater";
import { Button, Note, Switch } from "./ui";

/** The saved update preference, available independently of an update check. */
export function UpdateSettings(props: { updater: Updater; label: Label }) {
  const u = props.updater;
  effect(() => { void Promise.resolve().then(() => u.loadPreferences()); });
  return <View class="gap-2">
    <Switch testID="update-automatic" label={props.label("updatesAutomatic")} checked={u.automatic()}
      disabled={!u.preferencesReady() || u.preferencesLoading() || u.saving()} onChange={(value) => void u.setAutomatic(value)} />
    {u.preferenceError() && <Note warning text={props.label("updatesPreferencesError")} />}
    {u.preferenceError() && !u.preferencesReady() && <Button testID="update-preferences-retry" variant="secondary" class="self-start"
      label={props.label("updatesPreferencesRetry")} disabled={u.preferencesLoading()} onPress={() => void u.loadPreferences()} />}
  </View>;
}
