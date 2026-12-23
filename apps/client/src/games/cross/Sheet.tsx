import { memo, useMemo, type CSSProperties } from "react";
import { cwPrintAt, cwSquares, type CwPublic, type CwSquare } from "@vechirka/shared";

export const u = (n: number) => `calc(var(--u) * ${n})`;
const up = (s: string) => s.toLocaleUpperCase("uk");

/** Скільки слів уже видрукувано */
export const printed = (g: CwPublic, at: number) => (g.phase === "unmask" ? g.lines.length : g.phase === "print" ? g.lines.filter((_, i) => at >= cwPrintAt(i, g.lines.length)).length : 0);

interface CellProps {
  s: CwSquare;
  /** Літера в друці й чи була на її місці помилка */
  type: string | null;
  fixed: boolean;
  hot: boolean;
  lock: boolean;
  alb?: string;
}

const Cell = memo(function Cell({ s, type, fixed, hot, lock, alb }: CellProps) {
  const blot = !type && s.letters.length > 1;
  return (
    <i className="cw-cell" style={{ gridColumn: s.x + 1, gridRow: s.y + 1 }} data-blot={blot || undefined} data-hot={hot || undefined} data-lock={lock || undefined} data-fixed={fixed || undefined} data-alb={alb}>
      {s.n !== null && <small>{s.n}</small>}
      {type ? (
        <b className="cw-type">{up(type)}</b>
      ) : blot ? (
        <>
          <b className="cw-pen" data-a>
            {up(s.letters[0])}
          </b>
          <b className="cw-pen" data-b>
            {up(s.letters[1])}
          </b>
        </>
      ) : (
        s.letters[0] && (
          <b className="cw-pen" key={s.letters[0]}>
            {up(s.letters[0])}
          </b>
        )
      )}
    </i>
  );
});

/** Сітка кросворда: олівцем, поки працюємо, і свинцем, коли пішло в друк */
export function Grid({ g, at = 0, hot = null }: { g: CwPublic; at?: number; hot?: number | null }) {
  const squares = useMemo(() => cwSquares(g.words), [g.words]);
  const shown = printed(g, at);
  const cell = Math.min(75 / g.rows, 124 / g.cols, 9.4);
  return (
    <div className="cw-grid" style={{ "--cell": u(cell), gridTemplateColumns: `repeat(${g.cols}, var(--cell))`, gridTemplateRows: `repeat(${g.rows}, var(--cell))` } as CSSProperties} data-testid="cw-grid">
      {squares.map((s) => {
        const line = s.at.find(([i]) => i < shown);
        const type = line ? g.lines[line[0]].answer[line[1]] : null;
        const first = s.at.find(([, k]) => k === 0);
        return (
          <Cell
            key={`${s.x}-${s.y}`}
            s={s}
            type={type}
            fixed={!!type && (s.letters.length !== 1 || s.letters[0] !== type || s.at.some(([i]) => i < shown && !g.lines[i].text))}
            hot={hot !== null && s.at.some(([i]) => i === hot)}
            lock={!type && s.at.some(([i]) => g.words[i].lock)}
            alb={first ? `cw-word-${first[0]}` : undefined}
          />
        );
      })}
    </div>
  );
}

/** Шапка газети */
export function Masthead({ g }: { g: CwPublic }) {
  return (
    <header className="cw-mast">
      <span>Нічний випуск</span>
      <b>Добрий вечір</b>
      <span>{g.issue ? `Номер ${g.issue} з ${g.issues}` : "Ціна: дружба"}</span>
    </header>
  );
}
