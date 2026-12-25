import { useCallback, useEffect, useRef, useState } from "react";

export type TiltStatus = "off" | "asking" | "on" | "denied" | "nosensor" | "insecure";

/** Нахил, за якого бита їде на повній швидкості, і мертва зона, градуси */
const MAX_DEG = 20;
const DEAD_DEG = 2;

type IOSOrientation = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<"granted" | "denied"> };

export const tiltSupported = () => typeof window !== "undefined" && "DeviceOrientationEvent" in window;

/** Чому нахил недоступний (або null, якщо можна пробувати) */
export function tiltBlocker(): TiltStatus | null {
  if (!window.isSecureContext) return "insecure";
  if (!tiltSupported()) return "nosensor";
  return null;
}

function axis(d: number) {
  const a = Math.abs(d);
  if (a < DEAD_DEG) return 0;
  const k = Math.min(1, (a - DEAD_DEG) / (MAX_DEG - DEAD_DEG));
  return Math.sign(d) * Math.pow(k, 1.4);
}

/**
 * Нахил телефона як джойстик: телефон — таця, бита — кулька.
 * Нахил вправо → бита вправо на ТВ; верхній край від себе → бита вгору.
 */
export function useTilt() {
  const [status, setStatus] = useState<TiltStatus>("off");
  const joy = useRef({ x: 0, y: 0 });
  const raw = useRef<{ beta: number; gamma: number } | null>(null);
  const base = useRef<{ beta: number; gamma: number } | null>(null);

  const calibrate = useCallback(() => {
    if (raw.current) base.current = { ...raw.current };
  }, []);

  useEffect(() => {
    if (status !== "on" && status !== "asking") return;
    let got = false;
    const onOrient = (e: DeviceOrientationEvent) => {
      if (e.beta === null || e.gamma === null) return;
      got = true;
      raw.current = { beta: e.beta, gamma: e.gamma };
      if (!base.current) base.current = { ...raw.current };
      let dx = e.gamma - base.current.gamma;
      let dy = e.beta - base.current.beta;
      // Якщо телефон повернули горизонтально — осі міняються місцями
      const angle = screen.orientation?.angle ?? 0;
      if (angle === 90) [dx, dy] = [dy, -dx];
      else if (angle === 270 || angle === -90) [dx, dy] = [-dy, dx];
      joy.current = { x: axis(dx), y: axis(dy) };
    };
    window.addEventListener("deviceorientation", onOrient);
    const check = setTimeout(() => {
      if (!got) setStatus("nosensor");
    }, 1500);
    return () => {
      window.removeEventListener("deviceorientation", onOrient);
      clearTimeout(check);
    };
  }, [status]);

  /** Викликати з обробника натискання: iOS питає дозвіл лише у відповідь на жест */
  const enable = useCallback(async () => {
    const blocker = tiltBlocker();
    if (blocker) return setStatus(blocker);
    base.current = null;
    const req = (DeviceOrientationEvent as IOSOrientation).requestPermission;
    if (req) {
      setStatus("asking");
      try {
        if ((await req.call(DeviceOrientationEvent)) !== "granted") return setStatus("denied");
      } catch {
        return setStatus("denied");
      }
    }
    setStatus("on");
  }, []);

  const disable = useCallback(() => {
    setStatus("off");
    joy.current = { x: 0, y: 0 };
  }, []);

  return { status, joy, raw, enable, disable, calibrate };
}
