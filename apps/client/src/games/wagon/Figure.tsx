import { useEffect, useRef } from "react";
import { wgPassenger } from "@vechirka/shared";
import { coatOf, drawFigure, drawLantern, type Mood, type Pose } from "./draw";
import { drawThing } from "./things";

/** Постать гравця тими самими руками, що й на ТВ: 400×860 */
export function Figure({ n, color, pose = "stand", mood = "calm", height }: { n: number; color: string; pose?: Pose; mood?: Mood; height: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = ref.current!.getContext("2d")!;
    g.clearRect(0, 0, 400, 860);
    const look = wgPassenger(n);
    drawFigure(g, look, coatOf(look, color), pose, mood);
  }, [n, color, pose, mood]);
  return <canvas ref={ref} width={400} height={860} style={{ height, width: "auto", aspectRatio: "400 / 860" }} />;
}

export function Lantern({ height }: { height: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = ref.current!.getContext("2d")!;
    g.clearRect(0, 0, 200, 360);
    g.save();
    g.translate(-96, -330);
    drawLantern(g, false);
    g.restore();
  }, []);
  return <canvas ref={ref} width={200} height={360} className="wg-swing" style={{ height, width: "auto", aspectRatio: "200 / 360" }} />;
}

/** Річ із чужої валізи */
export function Thing({ i }: { i: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = ref.current!.getContext("2d")!;
    g.clearRect(0, 0, 200, 200);
    drawThing(g, i);
  }, [i]);
  return <canvas ref={ref} width={200} height={200} />;
}

/** Відбиток долоні на шибці */
export const Hand = ({ flip }: { flip?: boolean }) => (
  <svg viewBox="0 0 120 150" style={flip ? { transform: "scaleX(-1)" } : undefined} className="wg-hand">
    <g fill="#dfeee6">
      <path d="M34 84c-3 26 6 54 32 56 28 2 38-20 38-46 0-14-8-22-20-24-20-4-46-6-50 14z" />
      <path d="M30 78C24 60 20 36 24 26c3-8 12-6 14 2l8 42zM48 66C46 42 46 18 52 10c5-6 13-2 13 6l0 50zM68 66c4-24 8-42 15-48 6-4 12 1 11 9l-8 46zM90 78c6-16 14-28 20-30 7-1 9 6 6 12L102 92zM34 104C22 98 8 90 6 82c-1-7 7-10 13-6l20 12z" />
    </g>
    <path d="M44 92c14-8 34-6 46 6M46 112c12-10 30-8 40 4" stroke="#6f8f8b" strokeWidth="4" fill="none" opacity=".6" />
  </svg>
);
