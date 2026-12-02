import { Dictionary, Speech } from "cozydict-native";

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

export async function search(text: string): Promise<string[]> {
  return JSON.parse(await Dictionary.search(normalize(text)));
}

export async function lookup(text: string): Promise<Entry[]> {
  return JSON.parse(await Dictionary.lookup(normalize(text)));
}

export function translate(value: Translation, variant: Variant): string | null {
  return variant === "traditional" ? value.zhHant || value.zh : value.zh || value.zhHant;
}

export function pronounce(word: string, accent: Accent): Promise<void> {
  return Speech.speak(word, accent);
}
