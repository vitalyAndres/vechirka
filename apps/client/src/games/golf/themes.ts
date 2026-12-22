import type { GolfThemeId } from "@vechirka/shared";

export type FloorKind = "stripes" | "ripples" | "snow" | "stars" | "cracks" | "tiles" | "asphalt" | "furrows" | "concrete" | "tatami" | "planks";

/** Кольори поля: підлога (два тони й тип візерунка), борт, внутрішні стінки, «вода», пісок, бампери */
export interface GolfTheme {
  floor: FloorKind;
  a: string;
  b: string;
  rim: string;
  rimTop: string;
  wall: string;
  wallTop: string;
  wet: string;
  wetLine: string;
  wetEdge: string;
  sand: string;
  sandDot: string;
  bumper: string;
  bumperTop: string;
  /** Колір розмітки (стрілки, доріжки) */
  mark: string;
  flag: string;
}

const T = (o: Partial<GolfTheme> & Pick<GolfTheme, "floor" | "a" | "b" | "rim" | "rimTop">): GolfTheme => ({
  wall: o.rim,
  wallTop: o.rimTop,
  wet: "#2f86c9",
  wetLine: "#8fd0f5",
  wetEdge: "#1c5b92",
  sand: "#ecd08d",
  sandDot: "#cfa85a",
  bumper: "#e2574c",
  bumperTop: "#f7e9d2",
  mark: "#ffffff",
  flag: "#e8443a",
  ...o,
});

export const GOLF_LOOK: Record<GolfThemeId, GolfTheme> = {
  meadow: T({ floor: "stripes", a: "#4aa860", b: "#53b56a", rim: "#6f4526", rimTop: "#9a6638" }),
  beach: T({ floor: "ripples", a: "#efd9a7", b: "#e2c68b", rim: "#8c6a48", rimTop: "#c39b6d", wet: "#28a7b8", wetLine: "#a9ecef", wetEdge: "#f6f1df", sand: "#c98f4e", sandDot: "#a8713a", bumper: "#ef7d57", mark: "#8c6a48" }),
  ice: T({ floor: "snow", a: "#e6eef3", b: "#d3e0e9", rim: "#5b7f99", rimTop: "#93b4c8", wet: "#1f4f78", wetLine: "#5e93bb", wetEdge: "#f7fbfd", bumper: "#5b9bc4", bumperTop: "#ffffff", mark: "#5b7f99", flag: "#d8342c" }),
  space: T({ floor: "stars", a: "#1d2340", b: "#232b4e", rim: "#5a6388", rimTop: "#9aa5cc", wet: "#0a0c18", wetLine: "#4d57a0", wetEdge: "#6f7ac0", bumper: "#8d7f78", bumperTop: "#b5a69b", mark: "#aebaf0", flag: "#ffb63d" }),
  lava: T({ floor: "cracks", a: "#4d4245", b: "#3c3336", rim: "#2a2225", rimTop: "#6d5c5f", wall: "#6d5c5f", wallTop: "#978286", wet: "#f0641e", wetLine: "#ffd257", wetEdge: "#8d2308", bumper: "#241d20", bumperTop: "#f0641e", mark: "#e9d6c8", flag: "#ffd257" }),
  kitchen: T({ floor: "tiles", a: "#f1e8d8", b: "#d9c9ae", rim: "#7b4a2e", rimTop: "#b27a50", wet: "#c1331f", wetLine: "#ee7a55", wetEdge: "#8b1f11", bumper: "#6f93a3", bumperTop: "#f8f6ef", mark: "#7b4a2e" }),
  city: T({ floor: "asphalt", a: "#6b7280", b: "#626977", rim: "#c7cbd1", rimTop: "#eef0f2", wall: "#d9a514", wallTop: "#ffd451", wet: "#3a6f8f", wetLine: "#82b7d1", wetEdge: "#2b3038", bumper: "#e06a26", bumperTop: "#fff6e8", mark: "#f4f1e6", flag: "#ffd451" }),
  farm: T({ floor: "furrows", a: "#9cb553", b: "#8ca647", rim: "#7a5230", rimTop: "#b08050", wet: "#4b8fae", wetLine: "#a5d3e4", wetEdge: "#6f5a35", bumper: "#dcae3e", bumperTop: "#f4d67c", mark: "#fdf6dc" }),
  storage: T({ floor: "concrete", a: "#a7a59e", b: "#9a9890", rim: "#3f4348", rimTop: "#767c84", wet: "#26242b", wetLine: "#6a5f86", wetEdge: "#15141a", bumper: "#3d74a8", bumperTop: "#cfe0ef", mark: "#f3c431", flag: "#f3c431" }),
  dojo: T({ floor: "tatami", a: "#d8c98d", b: "#cbbb7b", rim: "#8d2f2a", rimTop: "#c04a42", bumper: "#8d2f2a", mark: "#8d2f2a", wet: "#3a2b2e", wetLine: "#59434a" }),
  raft: T({ floor: "planks", a: "#c4935a", b: "#a87744", rim: "#6b4522", rimTop: "#8f6232", wet: "#28a7b8", wetLine: "#a9ecef", bumper: "#ef7d57", mark: "#6b4522" }),
};
