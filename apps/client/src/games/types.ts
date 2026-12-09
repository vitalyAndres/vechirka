import type { FC } from "react";
import type { Room } from "@colyseus/sdk";
import type { PartyView, PlayerView } from "../lib/types";

export interface HostGameProps {
  room: Room;
  state: PartyView;
  players: PlayerView[];
}

export interface PlayerGameProps<Priv = unknown> extends HostGameProps {
  me: PlayerView;
  priv: Priv | null;
}

export interface GameViews {
  Host: FC<HostGameProps>;
  Player: FC<PlayerGameProps<any>>;
}
