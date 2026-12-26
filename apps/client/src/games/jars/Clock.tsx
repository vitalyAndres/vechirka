import type { CSSProperties } from "react";
import type { JarPublic } from "@vechirka/shared";

/** Годинник у кружальці, що тане: щоб секунди не сплутати з числом на банці */
export function Clock({ g, seconds }: { g: JarPublic; seconds: number }) {
  const all = Math.max(1, (g.timer?.duration ?? 1000) / 1000);
  return (
    <span className="zk-clock tabular-nums" style={{ "--left": `${Math.min(1, seconds / all) * 360}deg` } as CSSProperties} data-hot={seconds <= 3}>
      <b>{seconds}</b>
    </span>
  );
}
