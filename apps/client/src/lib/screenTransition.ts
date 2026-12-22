import { flushSync } from "react-dom";
import type { PartyView } from "./types";

/**
 * Плавні переходи між екранами через View Transitions API.
 * Браузер знімає «фото» старого екрана, React синхронно малює новий, і браузер анімує одне в інше —
 * без перемонтування компонентів (канвас-ігри не скидаються). Анімується лише область `.vt-screen`;
 * шапка й фон лишаються на місці. Де API немає (старі браузери) — екран просто змінюється, як раніше.
 *
 * Перехід буває лише на межі гри: лобі ↔ гра, фінал, «Ще раз». Фази й раунди всередині гри
 * змінюються без нього — інакше він раз у раз перебиває саму гру.
 */
/** Фаза публічного стану гри без повного розбору JSON (верхній ключ phase іде першим) */
function gamePhase(game: string) {
  return /"phase":"([^"]*)"/.exec(game)?.[1] ?? "";
}

export function screenKey(s: PartyView) {
  return s.phase === "playing" ? `playing|${s.selectedGame}|${gamePhase(s.game) === "final" ? "final" : ""}` : "lobby";
}

type StartVT = (cb: () => void) => { finished: Promise<void>; ready: Promise<void>; updateCallbackDone: Promise<void> };

export function canAnimateScreens() {
  const start = (document as unknown as { startViewTransition?: StartVT }).startViewTransition;
  return typeof start === "function" && document.visibilityState === "visible" && !matchMedia("(prefers-reduced-motion: reduce)").matches;
}

let token = 0;

/**
 * Застосувати оновлення з переходом. apply викликається рівно один раз (навіть якщо перехід не вдався);
 * applied — одразу після того, як новий стан намальовано (далі оновлення можна застосовувати напряму).
 */
export function runScreenTransition(apply: () => void, applied: () => void) {
  const root = document.documentElement;
  const my = ++token;
  root.dataset.vt = "scene";
  let done = false;
  const once = () => {
    if (done) return;
    done = true;
    try {
      flushSync(apply);
    } finally {
      applied();
    }
  };
  const finish = () => {
    if (token === my) delete root.dataset.vt;
  };
  try {
    const t = (document as unknown as { startViewTransition: StartVT }).startViewTransition.call(document, once);
    t.updateCallbackDone.catch(once);
    // Новий перехід скасовує попередній: ready відхиляється («Transition was skipped») — це нормально
    t.ready.catch(() => {});
    t.finished.then(finish, finish);
  } catch {
    once();
    finish();
  }
  // Підстраховка: якщо браузер так і не викликав колбек, стан однаково оновиться
  setTimeout(() => {
    if (!done) {
      once();
      finish();
    }
  }, 1500);
}
