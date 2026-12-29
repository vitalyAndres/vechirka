/**
 * Вбудовані пісні «Ду ю сінг інгліш?»: під час першого запуску йдуть у набори адмінки, а далі гра бере їх звідти.
 * Текстів пісень тут немає: say — три короткі фрази у власному кострубатому перекладі
 * (від найтемнішої до приспіву), doc — та сама пісня, переказана як папірець з установи.
 * ok — як ще пишуть назву (зокрема кирилицею на слух), who — як ще пишуть виконавця.
 */
export interface SingSong {
  id: string;
  /** Мова оригіналу */
  lang: "en" | "uk";
  title: string;
  /** Порожньо — народна */
  by: string;
  year?: number;
  ok?: string[];
  who?: string[];
  /** Переклад назви: якщо написали його, підкажемо, що треба оригінал */
  tr?: string;
  say?: [string, string, string];
  doc?: { kind: string; lines: [string, string, string] };
}

export const en = (id: string, title: string, by: string, year: number, ok: string[], who: string[], tr: string, say: SingSong["say"], doc?: SingSong["doc"]): SingSong => ({ id, lang: "en", title, by, year, ok, who, tr, say, doc });
/** Українська без року: народна або давня */
export const uk = (id: string, title: string, by: string, ok: string[], who: string[], say: SingSong["say"], doc?: SingSong["doc"]): SingSong => ({ id, lang: "uk", title, by, ok, who, say, doc });
/** Українська з роком */
export const ua = (id: string, title: string, by: string, year: number | undefined, ok: string[], who: string[], say: SingSong["say"], doc?: SingSong["doc"]): SingSong => ({ id, lang: "uk", title, by, year, ok, who, say, doc });
export const doc = (kind: string, a: string, b: string, c: string): SingSong["doc"] => ({ kind, lines: [a, b, c] });
