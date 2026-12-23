import type { RevClip, RevDevice, RevRec } from "./reverse";

/**
 * «Що це за звук?»: телефон таємно каже, що озвучити самими звуками, а зала під дверима вгадує.
 * Пише мікрофон екрана або телефона (спільний механізм із «Реверсом»); немає жодного — граємо наживо, без запису.
 */

export type NoisePhase = "intro" | "roundIntro" | "pick" | "rec" | "guess" | "reveal" | "best" | "final";
export type NoiseKind = "solo" | "duet";

/** Де це звучить: ефект, який можна накласти на запис */
export type NoiseFx = "none" | "wall" | "stairs" | "phone" | "cellar";
export const NOISE_FX: Record<NoiseFx, string> = {
  none: "Як є",
  wall: "За стінкою",
  stairs: "У під'їзді",
  phone: "По телефону",
  cellar: "З підвалу",
};

/** Варіант, що є щоразу. Інколи він і є правдою */
export const NOISE_THAT = "Те саме, про що всі подумали";

export const NOISE_POINTS = {
  /** Відповідь одразу й під кінець */
  fast: 300,
  slow: 150,
  /** Тому, хто озвучує: за кожного, хто вгадав, і за кожного, хто помилково подумав про те саме */
  hit: 100,
  that: 150,
};

/** Найдовший виступ (не більше за REV_MAX_MS: приймач спільний) */
export const NOISE_MAX_MS = 6000;

export interface NoiseCard {
  id: string;
  text: string;
  /** Порада, як це звучить */
  tip: string;
  /** Сцена на двох: хто є хто */
  roles?: [string, string];
}

export interface NoiseRec extends Pick<RevRec, "key" | "by" | "state" | "redo" | "error" | "clip"> {
  /** live — мікрофона немає ніде, слухаємо вухами */
  device: RevDevice | "live";
}

export interface NoisePlay {
  id: number;
  clip: RevClip;
  rate: number;
}

export interface NoiseAward {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface NoisePublic {
  phase: NoisePhase;
  kind: NoiseKind;
  round: number;
  totalRounds: number;
  multiplier: number;
  timer: { endsAt: number; duration: number } | null;
  serverNow: number;
  studio: string;
  tv: "unknown" | "ok" | "no";
  phones: string[];
  /** Хто за дверима; перший тримає кнопку */
  cast: string[];
  turn: number;
  turns: number;
  rec: NoiseRec | null;
  play: NoisePlay | null;
  options: string[];
  worth: number;
  actors: string[];
  done: string[];
  /** Скільки відповідей зали були про «те саме», % (null — ще ніхто не відповідав) */
  filth: number | null;
  reveal: {
    right: number;
    that: number;
    guesses: Record<string, number>;
    gained: Record<string, number>;
    fx: NoiseFx;
  } | null;
  best: { cast: string[]; text: string; fooled: number } | null;
  awards: NoiseAward[];
}

export interface NoisePrivate {
  /** Картки на вибір: лише тому, хто тримає кнопку */
  cards: NoiseCard[];
  /** Що саме озвучуємо */
  secret: NoiseCard | null;
  /** Моя роль у сцені на двох */
  role: string | null;
  fx: NoiseFx;
  answer: number | null;
  device: RevDevice | null;
}

export type NoiseAction =
  | { type: "mic"; ok: boolean }
  | { type: "device"; device: RevDevice }
  | { type: "card"; i: number }
  | { type: "rec"; on: boolean }
  | { type: "redo" }
  | { type: "fx"; fx: NoiseFx }
  | { type: "send" }
  | { type: "pass" }
  | { type: "level"; v: number }
  | { type: "answer"; i: number };
