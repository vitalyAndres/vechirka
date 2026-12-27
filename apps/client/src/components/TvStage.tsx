import type { CSSProperties, HTMLAttributes, ReactNode } from "react";
import { useStage } from "../lib/stage";
import "../stages.css";

interface Props extends HTMLAttributes<HTMLDivElement> {
  /** Назва для палітри: :root[data-stage="…"] у stages.css */
  name: string;
  /** Полотно на весь екран, під панеллю */
  scene?: ReactNode;
  /** Скільки місця внизу лишити під рядок гравців, px на екрані 1280×720 */
  foot?: number;
  children?: ReactNode;
}

/** Гра на весь екран ТВ: сцена під панеллю, а нижче панелі — написи й картки в кольорах гри. На Full HD написи ростуть разом з екраном */
export function TvStage({ name, scene, foot = 0, className = "", style, children, ...rest }: Props) {
  useStage(name);
  return (
    <div className={`tv-stage tv-ui ${className}`} style={{ "--foot": `calc(${foot}px * var(--tvz))`, ...style } as CSSProperties} {...rest}>
      <div className="tv-stage-box">{scene}</div>
      <div className="tv-stage-top">
        <div className="tv-zoom">{children}</div>
      </div>
    </div>
  );
}
