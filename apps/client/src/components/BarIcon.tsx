const PATHS = {
  theme: "M12 3a9 9 0 1 0 0 18c1.6 0 2.2-1 1.7-2.2-.6-1.5.2-2.8 1.9-2.8H18a3 3 0 0 0 3-3.2C20.7 7.3 16.8 3 12 3Zm-4.7 9.5a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Zm3-4a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Zm5 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Z",
  music: "M20 3 8.5 5.5V15.3a3.3 3.3 0 1 0 2 3V9.6L18 8v5.3a3.3 3.3 0 1 0 2 3Z",
  voice: "M3 4h18v12.5H11.5L6 21.5v-5H3Zm4.5 4v2h9V8Zm0 3.5v2h6v-2Z",
  sound: "M3 9v6h4.5L13 20V4L7.5 9Zm12.5-1.8v2.3a3 3 0 0 1 0 5v2.3a5.2 5.2 0 0 0 0-9.6Zm0-4.2v2.2a7.2 7.2 0 0 1 0 13.6V21a9.3 9.3 0 0 0 0-18Z",
  mute: "M3 9v6h4.5L13 20V4L7.5 9Zm12.3 0 1.4-1.4 2.3 2.3 2.3-2.3L22.7 9l-2.3 2.3 2.3 2.4-1.4 1.4-2.3-2.4-2.3 2.4-1.4-1.4 2.3-2.4Z",
};

/** Значок на верхній панелі ТВ: звичайно — емодзі, а в іграх зі своєю сценою (lib/stage.ts) — одноколірний силует */
export function BarIcon({ emoji, icon }: { emoji: string; icon: keyof typeof PATHS }) {
  return (
    <>
      <span className="bar-emoji">{emoji}</span>
      <svg className="bar-glyph hidden" viewBox="0 0 24 24" width="1.15em" height="1.15em" aria-hidden>
        <path d={PATHS[icon]} fill="currentColor" fillRule="evenodd" />
      </svg>
    </>
  );
}
