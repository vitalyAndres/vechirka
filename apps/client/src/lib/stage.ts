import { useLayoutEffect } from "react";

/** Скільки миша має постояти, щоб кнопки панелі пригасли */
const IDLE_MS = 4000;

/**
 * Гра на весь екран ТВ: сцена лежить під верхньою панеллю, а панель перевдягається в стиль гри.
 * Ставить на <html> data-stage="назва" (стилі `:root[data-stage="…"] .tv-bar` живуть поруч із грою)
 * і data-idle, коли миші давно не чути. null — звичайна панель платформи.
 */
export function useStage(name: string | null) {
  useLayoutEffect(() => {
    if (!name) return;
    const root = document.documentElement;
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
      delete root.dataset.stage;
      delete root.dataset.idle;
      window.removeEventListener("pointermove", wake);
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("keydown", wake);
    };
  }, [name]);
}
