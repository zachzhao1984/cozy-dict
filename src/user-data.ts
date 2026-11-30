import { Storage } from "nsh";
import type { Entry, Variant } from "./dictionary";

const storageKey = "lexicon.user.v2";
const legacyStorageKey = "lexicon.user.v1";

export interface SavedEntry {
  id: string;
  word: string;
  query: string;
}

export interface UserData {
  variant: Variant;
  history: string[];
  favorites: SavedEntry[];
}

export const defaults: UserData = {
  variant: "simplified",
  history: [],
  favorites: [],
};

export async function readUserData(): Promise<UserData> {
  const stored = (await Storage.getItem(storageKey)) ?? (await Storage.getItem(legacyStorageKey));
  if (!stored) return defaults;

  const { variant = defaults.variant, history = defaults.history, favorites = defaults.favorites } = JSON.parse(stored);
  return { variant, history, favorites };
}

export function saveUserData(data: UserData): Promise<void> {
  return Storage.setItem(storageKey, JSON.stringify(data));
}

export function toggleSavedEntry(entries: SavedEntry[], entry: Entry, query: string): SavedEntry[] {
  return entries.some(({ id }) => id === entry.id)
    ? entries.filter(({ id }) => id !== entry.id)
    : [{ id: entry.id, word: entry.word, query }, ...entries];
}
