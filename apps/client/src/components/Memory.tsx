import { useEffect, useState } from "react";
import type { Room } from "@colyseus/sdk";
import { Msg, type MemoryView } from "@vechirka/shared";
import type { PartyView } from "../lib/types";

/**
 * Пам'ять про зігране: скільки в обраній грі ще не траплялось і «забути» для нової компанії.
 * Забування не вернути, тому воно завжди в два кроки.
 */
export function Memory({ room, state, size }: { room: Room; state: PartyView; size: "tv" | "phone" }) {
  const [asking, setAsking] = useState(false);
  useEffect(() => setAsking(false), [state.selectedGame, state.memory]);
  if (!state.memory) return null;
  const { fresh, total } = JSON.parse(state.memory) as MemoryView;
  const tv = size === "tv";
  const btn = `shrink-0 rounded-full border-2 border-ink font-black whitespace-nowrap ${tv ? "px-2.5 py-0.5 text-sm" : "min-h-10 px-3 text-sm"}`;
  const forget = (what: "game" | "all") => {
    room.send(Msg.Forget, what);
    setAsking(false);
  };
  return (
    <div className={`flex flex-wrap items-center gap-x-2.5 gap-y-1.5 leading-tight font-bold ${tv ? "text-base" : "justify-center text-sm"}`} data-testid="memory">
      {asking ? (
        <>
          <span className={tv ? "w-full" : "w-full text-center"}>{tv ? "Забути зігране?" : "Нова компанія? Забути зігране:"}</span>
          <button type="button" className={`${btn} bg-sun text-ink`} onClick={() => forget("game")} data-testid="forget-game">
            У цій грі
          </button>
          <button type="button" className={`${btn} bg-sun text-ink`} onClick={() => forget("all")} data-testid="forget-all">
            У всіх іграх
          </button>
          <button type="button" className={`${btn} bg-night-3 text-cream`} onClick={() => setAsking(false)}>
            Ні
          </button>
        </>
      ) : (
        <>
          <span data-testid="memory-count">
            {fresh ? `Ще не грали: ${fresh} з ${total}` : "Усе вже грали, піде найдавніше"}
          </span>
          <button type="button" className={`underline decoration-2 underline-offset-4 opacity-80 hover:opacity-100 ${tv ? "" : "min-h-10 px-1"}`} onClick={() => setAsking(true)} data-testid="forget">
            Забути зігране
          </button>
        </>
      )}
    </div>
  );
}
