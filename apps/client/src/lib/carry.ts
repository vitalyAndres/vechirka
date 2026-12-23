import { getPlayerId, lastName, playerSession } from "./storage";

/**
 * Перехід на https-адресу того самого сервера: пам'ять браузера в неї своя, тож ідентифікатор
 * гравця переносимо в хеші посилання (на сервер він так не потрапляє) — і людина лишається собою.
 */
export function carryUrl(port: number, code: string, name: string): string {
  const data = encodeURIComponent(JSON.stringify({ id: getPlayerId(), code, name }));
  return `https://${location.hostname}:${port}/play#carry=${data}`;
}

export function takeCarry() {
  if (!location.hash.startsWith("#carry=")) return;
  try {
    const d = JSON.parse(decodeURIComponent(location.hash.slice(7))) as { id?: unknown; code?: unknown; name?: unknown };
    if (typeof d.id === "string" && d.id.length > 7 && typeof d.code === "string" && typeof d.name === "string") {
      localStorage.setItem("vk.playerId", d.id);
      lastName.set(d.name);
      playerSession.set({ code: d.code, name: d.name });
    }
  } catch {
    /* посилання зіпсоване — відкриється звичайна сторінка входу */
  }
  history.replaceState(null, "", location.pathname + location.search);
}
