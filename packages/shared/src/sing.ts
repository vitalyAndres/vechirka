/** «Ду ю сінг інгліш?»: пісня в кострубатому перекладі, а назву пишуть з телефона */

export const SING = {
  minPlayers: 2,
  maxPlayers: 8,
  /** Фраз у пісні; після них ще одна сходинка — скелет назви */
  lines: 3,
  /** Скільки разів за гру може заспівати один гравець */
  sings: 2,
  guess: 60,
} as const;

/** Пісня в наборі адмінки. Порожні say — пісня лише для папірців, порожні doc — лише для перекладу */
export interface SingSongData {
  lang: "en" | "uk";
  title: string;
  by: string;
  year: string;
  ok: string[];
  who: string[];
  tr: string;
  say1: string;
  say2: string;
  say3: string;
  kind: string;
  doc1: string;
  doc2: string;
  doc3: string;
}

/** Бали за сходинкою, на якій вгадано: перша фраза, друга, третя, скелет назви */
export const SING_POINTS = { steps: [400, 300, 200, 100], first: 50, by: 50, sing: 150 } as const;

export const SING_GRADES = [
  { title: "Сусіди стукають", text: "краще вже переклад" },
  { title: "Душевно", text: "для кухні саме те" },
  { title: "Зала підспівує", text: "хай і мимо нот" },
  { title: "Стадіон!", text: "везіть автографи" },
] as const;

/** literal — дослівно українською, english — українські пісні англійською, paper — пісня як папірець з установи */
export type SingAct = "literal" | "english" | "paper";
export type SingPhase = "intro" | "act" | "song" | "reveal" | "sing" | "clap" | "final";

export interface SingWrong {
  by: string;
  text: string;
}
export interface SingHit {
  id: string;
  /** Сходинка, на якій вгадано */
  step: number;
  points: number;
  /** Назвали й виконавця */
  by: boolean;
}

export interface SingAward {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface SingPublic {
  phase: SingPhase;
  mode: string;
  timer: { endsAt: number; duration: number } | null;
  serverNow: number;
  order: string[];
  act: SingAct;
  actNo: number;
  acts: number;
  mult: number;
  /** Номер пісні в грі, з 1 */
  song: number;
  songs: number;
  /** Мова рядків на екрані */
  say: "uk" | "en";
  step: number;
  /** Вид папірця, якщо пісню переказують документом */
  kind: string | null;
  /** Лише вже відкриті рядки */
  lines: string[];
  /** Скелет назви на останній сходинці */
  bones: string | null;
  /** Чи є виконавець, якого можна назвати */
  hasBy: boolean;
  hits: SingHit[];
  /** Просять наступну підказку */
  next: string[];
  answer: { title: string; by: string; year: number | null; lang: "uk" | "en"; id: string } | null;
  wrong: SingWrong[];
  /** Хто може заспівати після відповіді */
  volunteers: string[];
  /** Хто співає; під час відповіді — хто вже йде на сцену */
  singer: string | null;
  graded: string[];
  /** Оцінка співу після голосування */
  clap: { avg: number; points: number } | null;
  scores: Record<string, number>;
  awards: SingAward[];
}

export type SingNoteKind = "miss" | "near" | "translated" | "title" | "by" | "nobody";
export interface SingPrivate {
  /** Бали за назву в цій пісні */
  got: number | null;
  by: boolean;
  note: { n: number; kind: SingNoteKind; text: string } | null;
  /** До цього часу сервер не бере нових спроб */
  coolUntil: number;
  next: boolean;
  canSing: boolean;
  grade: number | null;
}

export type SingAction = { t: "guess"; n: number; v: string } | { t: "next"; n: number } | { t: "sing"; n: number } | { t: "enough" } | { t: "grade"; v: number };
