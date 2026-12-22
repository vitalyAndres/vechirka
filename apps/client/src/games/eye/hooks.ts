import { useEffect, useState } from "react";
import { eyeRevealPlan, type EyePublic } from "@vechirka/shared";

/** Скільки мс розкриття вже минуло (у часі плану) на мить останнього повідомлення сервера */
const passed = (g: EyePublic) => (g.timer ? g.timer.duration - (g.timer.endsAt - g.serverNow) : 0);

/** Чи показано на ТВ найточніший розріз. lag — на скільки мс відстати від ТВ */
export function useVerdict(g: EyePublic | null, lag = 0): boolean {
  const [seen, setSeen] = useState(0);
  const round = g?.phase === "reveal" ? g.round : 0;
  useEffect(() => {
    if (!g || !round || !g.timer || !g.reveal) return;
    const plan = eyeRevealPlan(g.reveal.results.length);
    const id = setTimeout(() => setSeen(round), Math.max(0, (plan.last / plan.total) * g.timer.duration - passed(g)) + lag);
    return () => clearTimeout(id);
  }, [round]); // eslint-disable-line react-hooks/exhaustive-deps
  return round > 0 && seen === round;
}

/** Чи вже згасло світло («Вибило пробки») */
export function useDark(g: EyePublic): boolean {
  const left = g.darkAt === null ? null : g.darkAt - g.serverNow;
  const [dark, setDark] = useState(left !== null && left <= 0);
  useEffect(() => {
    if (left === null) return setDark(false);
    const id = setTimeout(() => setDark(true), Math.max(0, left));
    return () => clearTimeout(id);
  }, [left]);
  return dark;
}
