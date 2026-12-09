import { Client } from "@colyseus/sdk";
import { JOIN_ERROR_TEXT } from "@vechirka/shared";

export function serverUrl() {
  if (import.meta.env.VITE_SERVER_URL) return import.meta.env.VITE_SERVER_URL as string;
  // У розробці сервер працює на 2567 на тому ж хості (зручно тестувати з телефона в локальній мережі).
  if (import.meta.env.DEV) return `${location.protocol}//${location.hostname}:2567`;
  return location.origin;
}

export const client = new Client(serverUrl());

/** Людський текст помилки входу */
export function joinErrorText(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  for (const [code, text] of Object.entries(JOIN_ERROR_TEXT)) if (msg.includes(code)) return text;
  if (/not found|not exist|invalid|expired/i.test(msg)) return JOIN_ERROR_TEXT.ROOM_NOT_FOUND;
  if (/fetch|network|connect/i.test(msg)) return "Немає зв'язку з сервером. Перевірте інтернет";
  return "Не вдалося підключитися. Спробуйте ще раз";
}
