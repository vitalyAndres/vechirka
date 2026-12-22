import { useEffect, useState } from "react";
import type { TelDrawing } from "@vechirka/shared";
import { serverUrl } from "../../lib/colyseus";

const cache = new Map<string, Promise<TelDrawing>>();

async function load(url: string): Promise<TelDrawing> {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(serverUrl() + url);
      if (r.ok) return (await r.json()) as TelDrawing;
      if (r.status === 404) return [];
    } catch {
      // Wi-Fi моргнув — пробуємо ще
    }
    if (i > 4) {
      cache.delete(url);
      return [];
    }
    await new Promise((ok) => setTimeout(ok, 400 * (i + 1)));
  }
}

export function sheet(url: string): Promise<TelDrawing> {
  let p = cache.get(url);
  if (!p) {
    if (cache.size > 80) cache.clear();
    cache.set(url, (p = load(url)));
  }
  return p;
}

/** Малюнки за адресами; null, доки не приїхали всі */
export function useSheets(urls: string[]): TelDrawing[] | null {
  const key = urls.join();
  const [got, setGot] = useState<{ key: string; list: TelDrawing[] } | null>(null);
  useEffect(() => {
    let on = true;
    void Promise.all(urls.map(sheet)).then((list) => on && setGot({ key, list }));
    return () => {
      on = false;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return got?.key === key ? got.list : null;
}
