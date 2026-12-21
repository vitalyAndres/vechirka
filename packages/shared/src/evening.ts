/**
 * «Підсумки вечора»: результати всіх зіграних у кімнаті ігор і номінації за весь вечір.
 * Сервер дописує результат щоразу, як гра доходить до фіналу; підсумки рахуються тут (чиста функція).
 */
import { getGame } from "./games";

export interface EveningEntry {
  playerId: string;
  name: string;
  avatar: number;
  bot?: boolean;
  score: number;
  /** Місце у грі: 1 — перше (однакові бали — однакове місце) */
  place: number;
}

export interface EveningGame {
  gameId: string;
  /** Скільки гравців грало */
  count: number;
  ranking: EveningEntry[];
  /** Нагороди фіналу гри */
  awards: { playerId: string; emoji: string; title: string }[];
}

export interface EveningRow {
  playerId: string;
  name: string;
  avatar: number;
  bot?: boolean;
  /** Кубкові очки: 5 за перше місце, 3 — за друге, 2 — за третє, 1 — за участь */
  cups: number;
  wins: number;
  seconds: number;
  lasts: number;
  played: number;
  awards: number;
  avgPlace: number;
  /** Остаточне місце у вечорі */
  place: number;
}

export interface EveningNomination {
  id: "star" | "silver" | "collector" | "steady" | "universal" | "comeback" | "warmup";
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

export interface EveningSummary {
  games: number;
  table: EveningRow[];
  nominations: EveningNomination[];
  /** Хронологія: гра й переможці */
  history: { gameId: string; title: string; emoji: string; winners: string[] }[];
}

/** Скільки ігор пам'ятає кімната */
export const EVENING_MAX_GAMES = 60;

export function cupPoints(place: number) {
  return place === 1 ? 5 : place === 2 ? 3 : place === 3 ? 2 : 1;
}

/** Місця за балами: однакові бали — однакове місце */
export function placesOf<T extends { score: number }>(list: T[]): (T & { place: number })[] {
  const sorted = [...list].sort((a, b) => b.score - a.score);
  return sorted.map((p) => ({ ...p, place: 1 + sorted.filter((q) => q.score > p.score).length }));
}

function plural(n: number, one: string, few: string, many: string) {
  const a = n % 10;
  const b = n % 100;
  if (a === 1 && b !== 11) return `${n} ${one}`;
  if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return `${n} ${few}`;
  return `${n} ${many}`;
}

/** Нічия: усі гравці з однаковими балами (або грав лише один) */
export function isDraw(g: EveningGame) {
  return g.ranking.length < 2 || g.ranking.every((r) => r.score === g.ranking[0].score);
}

export function eveningSummary(games: EveningGame[]): EveningSummary {
  const rows = new Map<string, EveningRow & { placeSum: number; cats: Set<string>; lostAt: number; comebackAt: number }>();
  games.forEach((g, gi) => {
    const last = Math.max(...g.ranking.map((r) => r.place));
    // Усі рівні (наприклад, ніхто не набрав балів) — нічия: лише очко за участь, без перемог і останніх місць
    const draw = isDraw(g);
    const cat = getGame(g.gameId)?.category ?? g.gameId;
    for (const r of g.ranking) {
      let row = rows.get(r.playerId);
      if (!row) {
        row = {
          playerId: r.playerId,
          name: r.name,
          avatar: r.avatar,
          bot: r.bot,
          cups: 0,
          wins: 0,
          seconds: 0,
          lasts: 0,
          played: 0,
          awards: 0,
          avgPlace: 0,
          place: 0,
          placeSum: 0,
          cats: new Set(),
          lostAt: -1,
          comebackAt: -1,
        };
        rows.set(r.playerId, row);
      }
      row.name = r.name;
      row.avatar = r.avatar;
      row.played++;
      if (draw) {
        row.placeSum += 1;
        row.cups += 1;
        continue;
      }
      row.placeSum += r.place;
      row.cups += cupPoints(r.place);
      if (r.place === 1) {
        row.wins++;
        row.cats.add(cat);
        if (row.lostAt >= 0 && row.comebackAt < 0) row.comebackAt = gi;
      }
      if (r.place === 2) row.seconds++;
      if (g.ranking.length > 1 && r.place === last && r.place > 1) {
        row.lasts++;
        if (row.lostAt < 0) row.lostAt = gi;
      }
    }
    for (const a of g.awards) {
      const row = rows.get(a.playerId);
      if (row) row.awards++;
    }
  });

  const all = [...rows.values()];
  for (const r of all) r.avgPlace = r.played ? r.placeSum / r.played : 0;
  all.sort((a, b) => b.cups - a.cups || b.wins - a.wins || a.avgPlace - b.avgPlace || a.name.localeCompare(b.name, "uk"));
  all.forEach((r, i) => {
    const prev = all[i - 1];
    r.place = prev && prev.cups === r.cups && prev.wins === r.wins ? prev.place : i + 1;
  });

  const nominations: EveningNomination[] = [];
  const best = <T,>(list: T[], key: (x: T) => number, min: number) => {
    const top = [...list].sort((a, b) => key(b) - key(a))[0];
    return top && key(top) >= min && list.filter((x) => key(x) === key(top)).length === 1 ? top : undefined;
  };
  const star = all[0];
  if (star && star.wins > 0) {
    nominations.push({
      id: "star",
      emoji: "👑",
      title: "Зірка вечора",
      playerId: star.playerId,
      text: `${plural(star.wins, "перемога", "перемоги", "перемог")} і ${plural(star.cups, "кубкове очко", "кубкові очки", "кубкових очок")}`,
    });
  }
  const silver = best(all, (r) => r.seconds, 2);
  if (silver) nominations.push({ id: "silver", emoji: "🥈", title: "Вічне срібло", playerId: silver.playerId, text: `друге місце ${plural(silver.seconds, "раз", "рази", "разів")} — золото вже близько` });
  const collector = best(all, (r) => r.awards, 2);
  if (collector) nominations.push({ id: "collector", emoji: "🏅", title: "Колекція нагород", playerId: collector.playerId, text: `${plural(collector.awards, "нагорода", "нагороди", "нагород")} з фіналів ігор` });
  const steadyPool = all.filter((r) => r.played >= 3 && r.playerId !== star?.playerId);
  const steady = best(steadyPool, (r) => -r.avgPlace, -Infinity);
  if (steady) nominations.push({ id: "steady", emoji: "🎯", title: "Стабільність", playerId: steady.playerId, text: `середнє місце ${steady.avgPlace.toFixed(1).replace(".", ",")} — завжди десь поруч із вершиною` });
  const universal = best(all, (r) => r.cats.size, 2);
  if (universal) nominations.push({ id: "universal", emoji: "🧭", title: "Універсал", playerId: universal.playerId, text: `перемоги в ${plural(universal.cats.size, "жанрі", "жанрах", "жанрах")} — від вікторин до хаосу` });
  // Камбек — переважно не для зірки вечора (у неї своя номінація)
  const comeback = all.find((r) => r.comebackAt >= 0 && r !== star) ?? all.find((r) => r.comebackAt >= 0);
  if (comeback) nominations.push({ id: "comeback", emoji: "🚀", title: "Камбек", playerId: comeback.playerId, text: "з останнього місця — просто на вершину" });
  const warmup = best(all, (r) => r.lasts, 2);
  if (warmup) nominations.push({ id: "warmup", emoji: "🐢", title: "Розгін ще триває", playerId: warmup.playerId, text: `останнє місце ${plural(warmup.lasts, "раз", "рази", "разів")}. Наступна гра — точно твоя` });

  return {
    games: games.length,
    table: all.map(({ placeSum: _p, cats: _c, lostAt: _l, comebackAt: _b, ...r }) => r),
    nominations,
    history: games.map((g) => {
      const info = getGame(g.gameId);
      return { gameId: g.gameId, title: info?.title ?? g.gameId, emoji: info?.emoji ?? "🎲", winners: isDraw(g) ? [] : g.ranking.filter((r) => r.place === 1).map((r) => r.playerId) };
    }),
  };
}
