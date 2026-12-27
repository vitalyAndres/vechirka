import { useLayoutEffect } from "react";
import "../stage.css";

/** Скільки миша має постояти, щоб кнопки панелі пригасли */
const IDLE_MS = 4000;

/**
 * Гра на весь екран ТВ: сцена лежить під верхньою панеллю, а панель перевдягається в стиль гри.
 * Ставить на <html> data-stage="назва" (вигляд панелі — у stage.css, а кольори --st-* гра дає у своєму css)
 * і data-idle, коли миші давно не чути. null — звичайна панель платформи.
 */
export function useStage(name: string | null) {
  useLayoutEffect(() => {
    if (!name) return;
    const root = document.documentElement;
    // Написи розраховано на 1280×720: на більшому екрані вони ростуть разом із ним
    const fit = () => root.style.setProperty("--tvz", String(Math.max(0.7, Math.min(2.4, innerWidth / 1280, innerHeight / 720)).toFixed(3)));
    fit();
    window.addEventListener("resize", fit);
    root.dataset.stage = name;
    let id: ReturnType<typeof setTimeout>;
    const wake = () => {
      delete root.dataset.idle;
      clearTimeout(id);
      id = setTimeout(() => (root.dataset.idle = ""), IDLE_MS);
    };
    wake();
    window.addEventListener("pointermove", wake);
    window.addEventListener("pointerdown", wake);
    window.addEventListener("keydown", wake);
    return () => {
      clearTimeout(id);
      window.removeEventListener("resize", fit);
      root.style.removeProperty("--tvz");
      delete root.dataset.stage;
      delete root.dataset.idle;
      window.removeEventListener("pointermove", wake);
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("keydown", wake);
    };
  }, [name]);
}

/** Поля полотна в px: зверху — панель, знизу — рядок гравців. Елемент має мати клас tv-pad */
export function stagePad(el: Element): { top: number; bottom: number } {
  const s = getComputedStyle(el);
  return { top: parseFloat(s.paddingTop) || 0, bottom: parseFloat(s.paddingBottom) || 0 };
}

/** У скільки разів каркас TvStage збільшує написи */
export const stageZoom = () => parseFloat(document.documentElement.style.getPropertyValue("--tvz")) || 1;

/** Щільність полотна всередині TvStage: там усе збільшено через zoom, тож пікселів треба більше */
export const stageDpr = () => Math.min(2, (window.devicePixelRatio || 1) * stageZoom());
