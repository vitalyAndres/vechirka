import { useEffect, useRef, useState } from "react";
import type { Room } from "@colyseus/sdk";
import type { PartyView } from "./types";

export type ConnStatus = "connected" | "reconnecting" | "closed";

/** Підписка на стан кімнати і статус з'єднання. */
export function useRoom(room: Room | null) {
  const [state, setState] = useState<PartyView | null>(null);
  const [status, setStatus] = useState<ConnStatus>("connected");
  const roomRef = useRef(room);
  roomRef.current = room;

  useEffect(() => {
    if (!room) return;
    setStatus("connected");
    const update = (s: any) => {
      const json = s?.toJSON?.() as Partial<PartyView> | undefined;
      // Перший знімок стану може прийти ще не декодованим повністю — чекаємо на повний.
      if (!json?.code || !json.players) return;
      setState(json as PartyView);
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
  }, [room]);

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
