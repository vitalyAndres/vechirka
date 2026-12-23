import { createContext, useContext } from "react";
import type { GameInfo } from "@vechirka/shared";

/** Чи ввімкнено в кімнаті режим 18+: деякі ігри мають для нього інше ім'я */
export const AdultRoom = createContext(false);

/** Гра під тим іменем, яке пасує кімнаті */
export function faceOf<T extends GameInfo | undefined>(game: T, adult: boolean): T {
  return adult && game?.adult ? { ...game, ...game.adult } : game;
}
export function useFace<T extends GameInfo | undefined>(game: T): T {
  return faceOf(game, useContext(AdultRoom));
}
