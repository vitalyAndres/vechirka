import { useEffect, useRef, useState } from "react";
import type { Room } from "@colyseus/sdk";
import { Msg, REACTIONS, ServerMsg } from "@vechirka/shared";
import type { PlayerView } from "../lib/types";
import { Avatar } from "./Avatar";
import { buzz, sfx } from "../lib/sfx";

/** Панель реакцій на телефоні */
export function ReactionBar({ room }: { room: Room }) {
  const [last, setLast] = useState<string | null>(null);
  return (
    <div className="sticker-sm flex justify-between gap-1 bg-night-2 px-2 py-2">
      {REACTIONS.map((e) => (
        <button
          key={e}
          className={`flex h-11 w-11 items-center justify-center rounded-xl text-2xl transition active:scale-75 ${
            last === e ? "bg-night-3" : ""
          }`}
          onClick={() => {
            room.send(Msg.React, e);
            buzz(15);
            setLast(e);
          }}
        >
          {e}
        </button>
      ))}
    </div>
  );
}

interface Flying {
  id: number;
  emoji: string;
  avatar: number;
  left: number;
  spin: number;
}

/** Шар на ТВ, де злітають реакції гравців */
export function ReactionLayer({ room, players }: { room: Room; players: PlayerView[] }) {
  const [items, setItems] = useState<Flying[]>([]);
  const next = useRef(0);
  const playersRef = useRef(players);
  playersRef.current = players;

  useEffect(() => {
    const off = room.onMessage(ServerMsg.Reaction, ({ playerId, emoji }: { playerId: string; emoji: string }) => {
      const p = playersRef.current.find((x) => x.id === playerId);
      if (!p) return;
      const id = next.current++;
      // Кожен гравець має «свою» смугу на екрані — реакції не злипаються.
      const idx = playersRef.current.indexOf(p);
      const lane = (idx + 0.5) / Math.max(playersRef.current.length, 1);
      const left = Math.min(94, Math.max(3, lane * 100 + (Math.random() * 8 - 4)));
      setItems((list) => [...list.slice(-30), { id, emoji, avatar: p.avatar, left, spin: Math.random() * 40 - 20 }]);
      sfx.reaction();
      setTimeout(() => setItems((list) => list.filter((x) => x.id !== id)), 3300);
    });
    return () => off();
  }, [room]);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
      {items.map((it) => (
        <div
          key={it.id}
          className="animate-float-up absolute bottom-4 flex flex-col items-center"
          style={{ left: `${it.left}%`, ["--spin" as string]: `${it.spin}deg` }}
        >
          <span className="text-6xl drop-shadow-[0_4px_0_rgb(0_0_0/0.35)]">{it.emoji}</span>
          <Avatar avatar={it.avatar} size={30} />
        </div>
      ))}
    </div>
  );
}
