import { useEffect, useRef, useState } from "react";
import type { RevRec } from "@vechirka/shared";
import { buzz } from "../../lib/sfx";

interface Props {
  rec: { state: RevRec["state"]; device: string };
  send: (a: { type: "rec"; on: boolean } | { type: "level"; v: number }) => void;
  /** Рівень мікрофона телефона */
  level: () => number;
  className: string;
  /** Другий рядок напису, доки не пише */
  idle?: string;
  /** Напис, доки пише */
  live?: string;
}

/** Велика червона кнопка: тримати, доки пише; короткий дотик лишає писати до другого */
export function RecButton({ rec: r, send, level, className, idle = "і говори", live = "Говори!" }: Props) {
  const btn = useRef<HTMLButtonElement>(null);
  const [held, setHeld] = useState(false);
  const pressed = useRef(0);
  const sent = useRef(false);
  const on = held || r.state === "on";

  // Плівка скінчилась або запис пішов далі
  useEffect(() => {
    if (r.state !== "on" && r.state !== "ready") {
      setHeld(false);
      sent.current = false;
    }
  }, [r.state]);
  useEffect(() => {
    if (r.state !== "on") return;
    let last = 0;
    const id = setInterval(() => {
      const v = r.device === "phone" ? level() : 0.35 + Math.random() * 0.3;
      btn.current?.style.setProperty("--lvl", v.toFixed(2));
      if (r.device === "phone" && (last = 1 - last)) send({ type: "level", v: Number(v.toFixed(2)) });
    }, 60);
    return () => clearInterval(id);
  }, [r.state, r.device]); // eslint-disable-line react-hooks/exhaustive-deps

  const begin = () => {
    if (r.state !== "ready" || sent.current) return;
    sent.current = true;
    pressed.current = performance.now();
    setHeld(true);
    buzz(25);
    send({ type: "rec", on: true });
  };
  const end = () => {
    if (!sent.current) return;
    sent.current = false;
    setHeld(false);
    buzz(15);
    send({ type: "rec", on: false });
  };
  /** Відпустили після короткого дотику — лишаємо писати, доки торкнуться вдруге */
  const release = () => {
    if (sent.current && performance.now() - pressed.current > 380) end();
  };

  return (
    <button
      ref={btn}
      className={className}
      data-on={on}
      data-testid="rev-rec"
      disabled={r.state === "busy"}
      onPointerDown={(e) => {
        if (sent.current) return end();
        e.currentTarget.setPointerCapture?.(e.pointerId);
        begin();
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if ((e.key === " " || e.key === "Enter") && !e.repeat) (e.preventDefault(), sent.current ? end() : begin());
      }}
    >
      {r.state === "busy" ? (
        "Хвильку…"
      ) : on ? (
        live
      ) : (
        <>
          Тримай
          <br />
          {idle}
        </>
      )}
    </button>
  );
}
