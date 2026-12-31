import { UpdatePreferences } from "cozydict-native";
import { openUrl, signal } from "nsh";
import { checkForUpdate, downloadUpdate, installAndRestart, installOnQuit } from "nsh/updater";
import type { AppUpdate, UpdateProgress } from "nsh/updater";

type Stage = "idle" | "checking" | "available" | "downloading" | "installing" | "ready" | "staged" | "current" | "error";
type Preferences = { automatic?: boolean; skipped?: string; [key: string]: unknown };

type UpdateServices = {
  load: () => Promise<string>;
  save: (value: string) => Promise<void>;
  check: typeof checkForUpdate;
  download: typeof downloadUpdate;
  restart: typeof installAndRestart;
  installOnQuit: typeof installOnQuit;
  open: typeof openUrl;
};

const services: UpdateServices = {
  load: () => UpdatePreferences.load(), save: (value) => UpdatePreferences.save(value),
  check: checkForUpdate, download: downloadUpdate, restart: installAndRestart,
  installOnQuit, open: openUrl,
};

/** One coordinator for startup and manual checks: NSH keeps the last checked update globally. */
export function createUpdater(api: UpdateServices = services) {
  const stage = signal<Stage>("idle");
  const update = signal<AppUpdate | null>(null);
  const progress = signal<UpdateProgress>({ received: 0 });
  const automatic = signal(false);
  const preferencesReady = signal(false);
  const preferencesLoading = signal(false);
  const saving = signal(false);
  const preferenceError = signal(false);
  let preferences: Preferences = {};
  let busy = false;
  let loading: Promise<boolean> | null = null;

  function loadPreferences(): Promise<boolean> {
    if (preferencesReady()) return Promise.resolve(true);
    if (loading) return loading;
    preferencesLoading.set(true);
    preferenceError.set(false);
    loading = (async () => {
      try {
        const stored: unknown = JSON.parse(await api.load());
        if (!stored || typeof stored !== "object" || Array.isArray(stored)) throw new Error("Invalid update preferences");
        preferences = stored as Preferences;
        automatic.set(preferences.automatic === true);
        preferencesReady.set(true);
        return true;
      } catch (error) {
        console.warn("Unable to load update preferences", error);
        preferenceError.set(true);
        return false;
      } finally {
        preferencesLoading.set(false);
        loading = null;
      }
    })();
    return loading;
  }

  async function persist(next: Preferences) {
    saving.set(true);
    preferenceError.set(false);
    try {
      await api.save(JSON.stringify(next));
      preferences = next;
      automatic.set(next.automatic === true);
      return true;
    } catch (error) {
      console.warn("Unable to save update preferences", error);
      preferenceError.set(true);
      return false;
    } finally { saving.set(false); }
  }

  async function download(autoInstall: boolean) {
    if (busy) return;
    busy = true;
    progress.set({ received: 0 });
    stage.set("downloading");
    try {
      await api.download((value) => progress.set(value));
      if (autoInstall) {
        stage.set("installing");
        await api.installOnQuit();
        stage.set("staged");
      } else stage.set("ready");
    } catch (error) {
      console.warn("Unable to download or prepare update", error);
      stage.set("error");
    } finally { busy = false; }
  }

  async function check(locale: string, quiet = false) {
    if (busy || saving() || stage() === "downloading" || stage() === "installing" || stage() === "ready" || stage() === "staged") return;
    busy = true;
    if (!quiet) stage.set("checking");
    let autoInstall = false;
    try {
      if (!await loadPreferences()) throw new Error("Update preferences unavailable");
      const found = await api.check({ locale });
      update.set(found);
      if (!found) stage.set(quiet ? "idle" : "current");
      else if (quiet && preferences.skipped === found.version) stage.set("idle");
      else if (quiet && preferences.automatic === true && found.canInstall) autoInstall = true;
      else stage.set("available");
    } catch (error) {
      console.warn("Unable to check for updates", error);
      stage.set(quiet ? "idle" : "error");
    } finally { busy = false; }
    if (autoInstall) await download(true);
  }

  async function skip() {
    if (busy || saving() || !update()) return;
    if (await persist({ ...preferences, skipped: update()!.version })) stage.set("idle");
  }

  async function setAutomatic(value: boolean) {
    if (!preferencesReady() || saving()) return;
    await persist({ ...preferences, automatic: value });
  }

  async function begin() {
    const found = update();
    if (busy || saving() || !found) return;
    if (found.canInstall) await download(false);
    else {
      busy = true;
      try {
        const result = await api.open(found.url);
        stage.set(result.opened ? "idle" : "error");
      } catch (error) { console.warn("Unable to open update page", error); stage.set("error"); }
      finally { busy = false; }
    }
  }

  async function install(restart: boolean) {
    if (busy || (stage() !== "ready" && !(restart && stage() === "staged"))) return;
    busy = true;
    stage.set("installing");
    try {
      if (restart) await api.restart();
      else { await api.installOnQuit(); stage.set("staged"); }
    } catch (error) { console.warn("Unable to install update", error); stage.set("error"); }
    finally { busy = false; }
  }

  function dismiss() {
    if (!busy && !saving() && stage() !== "ready") stage.set("idle");
  }

  return { stage, update, progress, automatic, preferencesReady, preferencesLoading, saving, preferenceError, loadPreferences, check, skip, setAutomatic, begin, install, dismiss };
}

export type Updater = ReturnType<typeof createUpdater>;
