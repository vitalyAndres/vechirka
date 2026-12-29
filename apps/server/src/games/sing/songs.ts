import type { SingSongData } from "@vechirka/shared";
import { SING_CLASSIC } from "./classic.ts";
import { SING_HITS } from "./hits.ts";
import type { SingSong } from "./song.ts";

export { SING_CLASSIC, SING_HITS };
export type { SingSong };

/** Усі вбудовані. Грають лише SING_HITS, класика чекає вимкненою в адмінці */
export const SING_SONGS: SingSong[] = [...SING_HITS, ...SING_CLASSIC];

/** id у базі: спільний для всіх ігор, тож із префіксом */
const SEED = "sg-";
export const singSeed = (s: SingSong): { id: string; data: SingSongData } => ({
  id: SEED + s.id,
  data: {
    lang: s.lang,
    title: s.title,
    by: s.by,
    year: s.year ? String(s.year) : "",
    ok: s.ok ?? [],
    who: s.who ?? [],
    tr: s.tr ?? "",
    say1: s.say?.[0] ?? "",
    say2: s.say?.[1] ?? "",
    say3: s.say?.[2] ?? "",
    kind: s.doc?.kind ?? "",
    doc1: s.doc?.lines[0] ?? "",
    doc2: s.doc?.lines[1] ?? "",
    doc3: s.doc?.lines[2] ?? "",
  },
});

/** Пісні з адмінки. Нема жодної ввімкненої — грають вбудовані хіти: без пісень гри не буде */
export function singSongs(items: { id: string; data: SingSongData }[]): SingSong[] {
  if (!items.length) return SING_HITS;
  return items.map(({ id, data: d }) => ({
    id: id.startsWith(SEED) ? id.slice(SEED.length) : id,
    lang: d.lang,
    title: d.title,
    by: d.by,
    year: Number(d.year) || undefined,
    ok: d.ok,
    who: d.who,
    tr: d.tr || undefined,
    say: d.say1 ? [d.say1, d.say2, d.say3] : undefined,
    doc: d.kind ? { kind: d.kind, lines: [d.doc1, d.doc2, d.doc3] } : undefined,
  }));
}
