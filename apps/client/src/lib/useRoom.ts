import { useEffect, useRef, useState } from "react";
import type { Room } from "@colyseus/sdk";
import type { PartyView } from "./types";
import { canAnimateScreens, runScreenTransition, screenKey, transitionKind } from "./screenTransition";

export type ConnStatus = "connected" | "reconnecting" | "closed";

/**
 * Підписка на стан кімнати і статус з'єднання.
 * Коли змінюється екран (лобі ↔ гра, фаза гри), оновлення йде через плавний перехід (screenTransition.ts).
 */
export function useRoom(room: Room | null, { phone = false }: { phone?: boolean } = {}) {
  const [state, setState] = useState<PartyView | null>(null);
  const [status, setStatus] = useState<ConnStatus>("connected");
  const roomRef = useRef(room);
  roomRef.current = room;
  const screen = useRef("");
  const pending = useRef(false);
  const latest = useRef<PartyView | null>(null);

  useEffect(() => {
    if (!room) return;
    setStatus("connected");
    const update = (s: any) => {
      const json = s?.toJSON?.() as Partial<PartyView> | undefined;
      // Перший знімок стану може прийти ще не декодованим повністю — чекаємо на повний.
      if (!json?.code || !json.players) return;
      const next = json as PartyView;
      latest.current = next;
      // Перехід уже чекає на кадр — він сам візьме найсвіжіший стан
      if (pending.current) return;
      const key = screenKey(next);
      const kind = transitionKind(screen.current, key, next, phone);
      screen.current = key;
      if (!kind || !canAnimateScreens()) {
        setState(next);
        return;
      }
      pending.current = true;
      runScreenTransition(
        kind,
        () => setState(latest.current),
        () => {
          pending.current = false;
          if (latest.current) screen.current = screenKey(latest.current);
        },
      );
    };
    const onDrop = () => setStatus("reconnecting");
    const onReconnect = () => setStatus("connected");
    const onLeave = () => setStatus("closed");
    if (room.state) update(room.state);
    room.onStateChange(update);
    room.onDrop(onDrop);
    room.onReconnect(onReconnect);
    room.onLeave(onLeave);
    return () => {
      room.onStateChange.remove(update);
      room.onDrop.remove(onDrop);
      room.onReconnect.remove(onReconnect);
      room.onLeave.remove(onLeave);
    };
  }, [room, phone]);

  return { state, status };
}

/** Не даємо телефону/ТВ заснути, поки сторінка відкрита. */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    const acquire = async () => {
      try {
        lock = await navigator.wakeLock.request("screen");
      } catch {
        /* користувач/браузер не дозволив — не критично */
      }
    };
    const onVisible = () => document.visibilityState === "visible" && acquire();
    acquire();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      lock?.release().catch(() => {});
    };
  }, [active]);
}
