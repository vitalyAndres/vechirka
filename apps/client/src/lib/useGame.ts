import { useEffect, useMemo, useRef, useState } from "react";
import type { Room } from "@colyseus/sdk";
import { GameMsg } from "@vechirka/shared";
import type { PartyView } from "./types";

/** Публічний стан поточної гри */
export function useGamePublic<T>(state: PartyView | null): T | null {
  const json = state?.game ?? "";
  return useMemo(() => {
    const g = json ? (JSON.parse(json) as T) : null;
    // Для браузерних перевірок: боти читають стан гри з екрана ведучого
    (window as unknown as { __gamePublic?: unknown }).__gamePublic = g;
    return g;
  }, [json]);
}

/** Приватний стан гравця. Після підписки просимо сервер надіслати актуальний. */
export function useGamePrivate<T>(room: Room | null): T | null {
  const [view, setView] = useState<T | null>(null);
  useEffect(() => {
    if (!room) return;
    const off = room.onMessage(GameMsg.Private, (json: string) => setView(JSON.parse(json) as T));
    room.send(GameMsg.Sync);
    return () => off();
  }, [room]);
  return view;
}

/**
 * Зворотний відлік до endsAt (час сервера).
 * Різницю годинників оцінюємо за serverNow з останнього оновлення.
 */
export function useCountdown(timer: { endsAt: number; duration: number } | null, serverNow: number) {
  // Звіряємось одразу, а не після першого показу: інакше годинник на мить блимає чужим числом
  const offset = useRef(serverNow - Date.now());
  useEffect(() => {
    offset.current = serverNow - Date.now();
  }, [serverNow]);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!timer) return;
    const id = setInterval(() => tick((n) => n + 1), 200);
    return () => clearInterval(id);
  }, [timer]);
  if (!timer) return { seconds: 0, fraction: 0, active: false };
  const left = Math.max(0, timer.endsAt - (Date.now() + offset.current));
  return { seconds: Math.ceil(left / 1000), fraction: timer.duration ? left / timer.duration : 0, active: true };
}

/** Скільки мс минуло від початку фази — за годинником сервера; на паузі стоїть */
export function useElapsed(g: { timer: { endsAt: number; duration: number } | null; serverNow: number }, paused: boolean): () => number {
  const r = useRef({ key: "", offset: -Infinity, start: 0, frozen: null as number | null });
  const s = r.current;
  const key = `${g.timer?.endsAt}|${paused}`;
  if (s.key !== key) {
    s.key = key;
    s.offset = -Infinity;
    s.start = g.timer ? g.timer.endsAt - g.timer.duration : g.serverNow;
    s.frozen = paused ? g.serverNow - s.start : null;
  }
  // Кожне повідомлення трохи запізнюється мережею; найшвидше з них — найточніше
  s.offset = Math.max(s.offset, g.serverNow - Date.now());
  return () => s.frozen ?? Date.now() + s.offset - s.start;
}
