import type { Room } from "@colyseus/sdk";

/** Кімната гравця, до якої щойно підключилися на головній сторінці. */
let pending: Room | null = null;

export function setPendingRoom(r: Room) {
  pending = r;
}

export function takePendingRoom(): Room | null {
  const r = pending;
  pending = null;
  return r;
}
