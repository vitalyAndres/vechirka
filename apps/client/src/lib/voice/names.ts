/** Гравці, що сказали, як їх вимовляти: ім'я на екрані → як звучить */
let said: { find: RegExp; say: string }[] = [];

export function setSaidNames(players: { name: string; say?: string }[]) {
  said = players
    .filter((p) => p.say)
    // Довші першими: «Оля Б» раніше за «Оля»
    .sort((a, b) => b.name.length - a.name.length)
    .map((p) => ({ find: new RegExp(`(?<![\\p{L}\\p{M}\\d])${p.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{M}\\d])`, "gu"), say: p.say! }));
}

/** Імена в репліці — такими, як їх просили вимовляти. Лише для голосу: на екрані ім'я не змінюється */
export function sayNames(text: string): string {
  if (!said.length) return text;
  // Через мітки, щоб уже замінене ім'я не замінилося вдруге
  said.forEach((s, i) => (text = text.replace(s.find, String.fromCharCode(0xe000 + i))));
  return text.replace(/[\ue000-\ue0ff]/g, (c) => said[c.charCodeAt(0) - 0xe000]?.say ?? "");
}
