const INK = "#1d1a26";

/** Динаміт із гнотом, який коротшає; у магічній — колба з зіллям, яке закипає */
export function Dynamite({ stage, magic }: { stage: 0 | 1 | 2; magic?: boolean }) {
  const st = { stroke: INK, strokeWidth: 5, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
  if (magic) {
    const c = ["#7fd35a", "#e6c23a", "#ff5a3c"][stage];
    return (
      <svg viewBox="0 0 140 170" className="cu-tnt" data-stage={stage} aria-hidden>
        <g {...st}>
          <path d="M54 52V26h32v26q40 18 40 58 0 46-56 46t-56-46q0-40 40-58z" fill="#e8f6ff" />
          <path d={`M${stage ? 22 : 18} ${stage === 2 ? 78 : 96}q24-12 48 0t48-2q8 60-44 60-56 0-52-58z`} fill={c} strokeWidth={4} />
          <path d="M48 22h44v10H48z" fill="#a8703c" />
          <path d="M36 122q-2-16 6-26" fill="none" stroke="#fff" strokeWidth={6} />
          <g className="cu-bubbles" fill={c} strokeWidth={3.5}>
            <circle cx="58" cy="112" r="7" />
            <circle cx="84" cy="124" r="5" />
            {stage > 0 && <circle cx="70" cy="60" r="8" />}
            {stage > 0 && <circle cx="96" cy="100" r="8" />}
            {stage > 1 && <circle cx="60" cy="10" r="9" />}
            {stage > 1 && <circle cx="84" cy="4" r="6" />}
          </g>
        </g>
      </svg>
    );
  }
  const fuse = ["M70 62q-4-22 14-28t22-22", "M70 62q-4-22 14-28", "M70 62q-1-8 3-14"][stage];
  const [x, y] = [
    [107, 11],
    [85, 33],
    [74, 46],
  ][stage];
  return (
    <svg viewBox="0 0 140 170" className="cu-tnt" data-stage={stage} aria-hidden>
      <g {...st}>
        <path d={fuse} fill="none" strokeWidth={9} />
        <path d={fuse} fill="none" stroke="#e9d9b0" strokeWidth={3.5} strokeDasharray="6 5" />
        <path d="M22 66h32v88H22zM86 66h32v88H86z" fill="#c23b2e" />
        <path d="M50 60h40v98H50z" fill="#de4b3a" />
        <path d="M16 90h108v30H16z" fill="#fbf1df" />
        <path d="M70 92q2 8 9 12 5 4 2 10-3 5-11 5t-11-5q-3-6 3-11 4-4 4-7 5 3 4-4z" fill="#ff9a3c" strokeWidth={3.5} />
        <path d="M30 98l8 14M38 98l-8 14M102 98l8 14M110 98l-8 14" fill="none" strokeWidth={4} />
        <g transform={`translate(${x} ${y})`}>
          <path className="cu-spark" d="M0-17l4 11 12-3-7 9 9 8-12 0-3 12-6-11-12 4 7-9-9-8 12-1z" fill="#ffcf3c" strokeWidth={3} />
        </g>
      </g>
    </svg>
  );
}
