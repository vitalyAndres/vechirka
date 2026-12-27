import type { CSSProperties, HTMLAttributes, ReactNode } from "react";
import { MotionConfig } from "framer-motion";
import { stageZoom, useStage } from "../lib/stage";
import "../stages.css";

/** Анімації layout у framer-motion міряють екранні px, а зсув ставлять уже всередині zoom: без поправки рядки перелітали б своє місце */
const unzoom = (p: { x: number; y: number }) => {
  const z = "currentCSSZoom" in Element.prototype ? stageZoom() : 1;
  return { x: p.x / z, y: p.y / z };
};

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
        <div className="tv-zoom">
          <MotionConfig transformPagePoint={unzoom}>{children}</MotionConfig>
        </div>
      </div>
    </div>
  );
}
