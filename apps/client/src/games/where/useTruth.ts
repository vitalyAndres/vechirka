import { useEffect, useState } from "react";
import { whereRevealPlan, type WherePublic } from "@vechirka/shared";

/** Чи вже впала на ТВ правильна відповідь: до того ні телефон, ні ведучий її не видають. lag — на скільки мс відстати від ТВ */
export function useTruth(g: WherePublic | null, lag = 0): boolean {
  const [seen, setSeen] = useState(0);
  const round = g?.phase === "reveal" ? g.round : 0;
  useEffect(() => {
    if (!g || !round || !g.timer || !g.reveal) return;
    const plan = whereRevealPlan(g.reveal.marks.length);
    const passed = g.timer.duration - (g.timer.endsAt - g.serverNow);
    const id = setTimeout(() => setSeen(round), Math.max(0, (plan.truth / plan.total) * g.timer.duration - passed) + lag);
    return () => clearTimeout(id);
  }, [round]); // eslint-disable-line react-hooks/exhaustive-deps
  return round > 0 && seen === round;
}
