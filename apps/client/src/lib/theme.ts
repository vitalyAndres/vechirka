/**
 * Тема оформлення: атрибут data-theme на <html> (палітра й шрифти — у themes.css),
 * декорації фону — у Backdrop. Кімната синхронізує тему ведучого на всі телефони.
 */
import { useEffect, useSyncExternalStore } from "react";
import type { Room } from "@colyseus/sdk";
import { DEFAULT_THEME, Msg, isThemeId, type ThemeId } from "@vechirka/shared";

const KEY = "vk.theme";
const listeners = new Set<() => void>();

function stored(): ThemeId {
  try {
    const v = localStorage.getItem(KEY);
    return isThemeId(v) ? v : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

let current: ThemeId = stored();
if (typeof document !== "undefined") document.documentElement.dataset.theme = current;

/** Застосувати тему на цьому пристрої (і запам'ятати як останню) */
export function applyTheme(id: string) {
  if (!isThemeId(id) || id === current) return;
  current = id;
  document.documentElement.dataset.theme = id;
  try {
    localStorage.setItem(KEY, id);
  } catch {
    /* приватний режим */
  }
  listeners.forEach((l) => l());
}

export function useTheme(): ThemeId {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
}

/** Тема кімнати: телефони й ТВ показують ту, що обрав ведучий */
export function useRoomTheme(theme: string | undefined) {
  useEffect(() => {
    if (theme) applyTheme(theme);
  }, [theme]);
}

/** Ведучий: нова кімната одразу отримує тему, якою грали минулого разу */
export function useHostThemeSync(room: Room | null, roomTheme: string | undefined) {
  useEffect(() => {
    if (!room || !roomTheme) return;
    const mine = stored();
    if (roomTheme === DEFAULT_THEME && mine !== DEFAULT_THEME) room.send(Msg.SetTheme, mine);
    // Лише при підключенні: далі тему міняють кнопкою
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room, !!roomTheme]);
}

export function setRoomTheme(room: Room, id: ThemeId) {
  applyTheme(id);
  room.send(Msg.SetTheme, id);
}
