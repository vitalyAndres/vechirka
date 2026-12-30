import { useEffect, useRef, useState } from "react";
import { CURSE_RUNES, CURSE_RUNE_MIN, curseRuneScore, type CurseRuneId } from "@vechirka/shared";
import { buzz } from "../../lib/sfx";

type Pt = [number, number];
const d = (p: readonly (readonly [number, number])[]) => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");

export const RuneIcon = ({ id }: { id: CurseRuneId }) => (
  <svg viewBox="0 0 100 100" className="cu-icon" aria-hidden>
    <path d={d(CURSE_RUNES[id])} fill="none" stroke="currentColor" strokeWidth="9" strokeLinejoin="round" strokeLinecap="round" />
  </svg>
);

/** Обведи руну одним рухом. Відпустив палець — чари полетіли, а крива каракуля розсипалась */
export function RunePad({ id, next, onDraw }: { id: CurseRuneId; next: CurseRuneId | undefined; onDraw: (acc: number) => void }) {
  const [path, setPath] = useState<Pt[]>([]);
  const [note, setNote] = useState<{ text: string; good: boolean } | null>(null);
  const pts = useRef<Pt[]>([]);
  const down = useRef(false);
  useEffect(() => setPath([]), [id]);
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), 900);
    return () => clearTimeout(t);
  }, [note]);
  const at = (e: React.PointerEvent<SVGSVGElement>): Pt => {
    const r = e.currentTarget.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100];
  };
  const finish = () => {
    if (!down.current) return;
    down.current = false;
    const acc = curseRuneScore(id, pts.current);
    if (acc < CURSE_RUNE_MIN) {
      if (pts.current.length > 4) setNote({ text: "Розсипалась, ще раз", good: false });
      buzz(60);
      setPath([]);
      return;
    }
    buzz([20, 30, 20]);
    setNote({ text: acc > 0.85 ? "Бездоганно!" : acc > 0.6 ? "Летить!" : "Кривенько, але летить", good: true });
    onDraw(acc);
  };
  const [sx, sy] = CURSE_RUNES[id][0];
  return (
    <div className="flex flex-col items-center gap-2">
      <svg
        viewBox="0 0 100 100"
        className="cu-pad"
        data-testid="curse-rune"
        data-rune={id}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          down.current = true;
          pts.current = [at(e)];
          setPath(pts.current);
        }}
        onPointerMove={(e) => {
          if (!down.current) return;
          pts.current = [...pts.current, at(e)];
          setPath(pts.current);
        }}
        onPointerUp={finish}
        onPointerCancel={finish}
        onContextMenu={(e) => e.preventDefault()}
      >
        <path d={d(CURSE_RUNES[id])} fill="none" stroke="#cbb6f2" strokeWidth="9" strokeLinejoin="round" strokeLinecap="round" />
        <path d={d(CURSE_RUNES[id])} fill="none" stroke="#6a35a8" strokeWidth="1.6" strokeDasharray="4 3.4" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={sx} cy={sy} r="5" fill="#6a35a8" />
        {path.length > 1 && <path d={d(path)} fill="none" stroke="#1d1a26" strokeWidth="4.5" strokeLinejoin="round" strokeLinecap="round" />}
      </svg>
      <div className="flex min-h-8 items-center gap-3 text-base font-black">
        {note ? <span className={note.good ? "text-[#ffd34d]" : "text-[#ffb3a1]"}>{note.text}</span> : next && <span className="flex items-center gap-2 opacity-90">Далі <RuneIcon id={next} /></span>}
      </div>
    </div>
  );
}
