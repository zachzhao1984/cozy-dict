import { Dictionary, Speech } from "cozydict-native";
import { AudioPlayer, Sound, network } from "nsh";

export type Variant = "simplified" | "traditional";
export type Accent = "en-US" | "en-GB";
export type InflectionKind = "plural" | "third_person" | "past" | "past_participle" | "present_participle" | "comparative" | "superlative";

export interface Translation {
  zh: string | null;
  zhHant: string | null;
}

export interface Sense extends Translation {
  pos: string | null;
  ipaUs: string | null;
  ipaUk: string | null;
  grammarTag: string | null;
  en: string | null;
  examples: (Translation & { en: string })[];
  synonyms: string[];
  antonyms: string[];
}

export interface FamilyEntry {
  word: string;
  available: boolean;
}

export interface RelatedEntry extends Translation {
  id: string;
  query: string;
  word: string;
}

export interface Entry {
  id: string;
  word: string;
  layer: "core" | "inflection" | "phrase" | "proper" | "collocation" | "gloss";
  ipaUs: string | null;
  ipaUk: string | null;
  level: string | null;
  examTags: string[];
  inflections: Partial<Record<InflectionKind, string>>;
  syllables: string | null;
  senses: Sense[];
  wordFamily: FamilyEntry[];
  phrases: RelatedEntry[];
  collocations: RelatedEntry[];
  properNames: RelatedEntry[];
}

export function normalize(text: string): string {
  return text.normalize("NFC").trim().replace(/[‘’]/g, "'").replace(/\s+/g, " ").toLowerCase();
}

export function containsHan(text: string): boolean {
  return /\p{Script=Han}/u.test(text);
}

export async function search(text: string): Promise<string[]> {
  return JSON.parse(await Dictionary.search(normalize(text)));
}

export async function lookup(text: string): Promise<Entry[]> {
  return JSON.parse(await Dictionary.lookup(normalize(text)));
}

export async function reverseLookup(text: string): Promise<RelatedEntry[]> {
  return JSON.parse(await Dictionary.reverseLookup(normalize(text)));
}

export function translate(value: Translation, variant: Variant): string | null {
  return variant === "traditional" ? value.zhHant || value.zh : value.zh || value.zhHant;
}

export async function pronounceExample(text: string): Promise<void> {
  const audio = await Speech.synthesizeExample(text);
  const url = URL.createObjectURL(new Blob([audio], { type: "audio/wav" }));
  let player: AudioPlayer | undefined;
  try {
    player = new AudioPlayer(url);
    const current = player;
    await new Promise<void>((resolve, reject) => {
      current.on("end", resolve);
      current.on("error", (error) => reject(new Error(error.message)));
      void current.play().catch(reject);
    });
  } finally {
    player?.dispose();
    URL.revokeObjectURL(url);
  }
}

export async function pronounce(word: string, accent: Accent): Promise<void> {
  if (!network().online) return Speech.speak(word, accent);
  try {
    const audio = await Speech.synthesize(word, accent);
    const sound = await Sound.load(audio);
    try {
      sound.play();
      await new Promise<void>((resolve) => setTimeout(resolve, Math.ceil(sound.duration * 1_000)));
    } finally {
      sound.dispose();
    }
  } catch (error) {
    console.warn("Online pronunciation unavailable; using system voice", error);
    await Speech.speak(word, accent);
  }
}
