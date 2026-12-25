import { mount, signal, Text, View } from "nsh";
import type { UpdateProgress } from "nsh/updater";
import { createUpdater } from "../../src/updater";
import { UpdateOverlay } from "../../src/update-overlay";
import { UpdateSettings } from "../../src/update-settings";
import { copy } from "../../src/copy";
import type { DictionaryState } from "../../src/state";
import { Button } from "../../src/ui";

function Fixture() {
  let stored = "{}";
  let onProgress: ((value: UpdateProgress) => void) | null = null;
  let complete: (() => void) | null = null;
  let rejectSave = false;
  let version = "2.0.0";
  let canInstall = true;
  let canOpen = true;
  const checkCount = signal(0);
  const installed = signal(0);
  const state = { language: () => "zh" } as DictionaryState;
  const updater = createUpdater({
    load: async () => stored,
    save: async (value) => { if (rejectSave) throw new Error("save failed"); stored = value; },
    check: async () => { checkCount.set(checkCount() + 1); return { version, notes: "Release notes", url: "https://example.com", canInstall, shell: false }; },
    download: async (progress) => {
      onProgress = progress ?? null;
      await new Promise<void>((resolve) => { complete = resolve; });
    },
    restart: async () => { installed.set(installed() + 1); },
    installOnQuit: async () => { installed.set(installed() + 1); },
    open: async () => ({ opened: canOpen }),
  });
  return <View class="flex-1 gap-2 p-4">
    <Button label="check" onPress={() => void updater.check("zh")} />
    <Button label="quiet" onPress={() => void updater.check("zh", true)} />
    <Button label="progress" onPress={() => onProgress?.({ received: 25, total: 100 })} />
    <Button label="unknown" onPress={() => onProgress?.({ received: 500000 })} />
    <Button label="finish" onPress={() => complete?.()} />
    <Button label="reject save" onPress={() => { rejectSave = true; }} />
    <Button label="allow save" onPress={() => { rejectSave = false; }} />
    <Button label="new version" onPress={() => { version = "2.1.0"; }} />
    <Button label="external only" onPress={() => { canInstall = false; canOpen = false; }} />
    <Text testID="checks">{String(checkCount())}</Text>
    <Text testID="installed">{String(installed())}</Text>
    <UpdateSettings updater={updater} label={(key) => copy[key].zh} />
    <UpdateOverlay updater={updater} state={state} />
  </View>;
}
mount(Fixture);
