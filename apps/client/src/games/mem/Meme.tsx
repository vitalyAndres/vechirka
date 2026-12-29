import { useEffect, useRef, useState, type CSSProperties } from "react";
import { MEM, memTemplate, type MemView } from "@vechirka/shared";
import { forgetFits, paintMeme, type MemPaint } from "./text";

const pictures = new Map<string, Promise<HTMLImageElement | null>>();
/** Своє фото з сервера; не відкрилось — мем лишається на темному тлі */
function picture(url: string) {
  let p = pictures.get(url);
  if (!p) {
    p = new Promise((done) => {
      const im = new Image();
      im.crossOrigin = "anonymous";
      im.onload = () => done(im);
      im.onerror = () => (pictures.delete(url), done(null));
      im.src = url;
    });
    pictures.set(url, p);
  }
  return p;
}
let fonts: Promise<unknown> | null = null;
const loadFonts = () => (fonts ??= Promise.all(["400 40px 'Russo One'", "800 40px 'Rubik Variable'"].map((f) => document.fonts.load(f, "ЇжакMeme1"))).then(forgetFits, () => {}));

type Src = Pick<MemView, "tpl" | "url" | "texts">;

/** Мем на полотні; edit — номер місця, яке зараз пишуть */
export function Meme({ m, edit, className = "", style, onSlot }: { m: Src; edit?: number | null; className?: string; style?: CSSProperties; onSlot?: (i: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [photo, setPhoto] = useState<HTMLImageElement | null>(null);
  const [, ready] = useState(0);
  useEffect(() => {
    let on = true;
    void loadFonts().then(() => on && ready(1));
    return () => void (on = false);
  }, []);
  useEffect(() => {
    setPhoto(null);
    if (!m.url) return;
    let on = true;
    void picture(m.url).then((im) => on && setPhoto(im));
    return () => void (on = false);
  }, [m.url]);
  const drawn = useRef("");
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const draw = () => {
      const k = Math.min(2, Math.max(0.4, (cv.getBoundingClientRect().width * devicePixelRatio) / MEM.w || 1));
      const w = Math.round(MEM.w * k);
      if (cv.width !== w) (cv.width = w), (cv.height = Math.round(MEM.h * k)), (drawn.current = "");
      const key = JSON.stringify([m.tpl, m.texts, edit, !!photo, document.fonts.check("400 40px 'Russo One'"), w]);
      if (drawn.current === key) return;
      drawn.current = key;
      const g = cv.getContext("2d")!;
      g.setTransform(k, 0, 0, k, 0, 0);
      paintMeme(g, { tpl: m.tpl, texts: m.texts, photo, edit });
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(cv);
    return () => ro.disconnect();
  });
  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={`${memTemplate(m.tpl)?.title ?? "Мем"}. ${m.texts.filter(Boolean).join(". ")}`}
      className={`block aspect-[4/3] ${className}`}
      style={style}
      data-testid="mem-meme"
      onClick={
        onSlot &&
        ((e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const [x, y] = [((e.clientX - r.left) / r.width) * MEM.w, ((e.clientY - r.top) / r.height) * MEM.h];
          const i = memTemplate(m.tpl)!.slots.findIndex((s) => x >= s.x - 10 && x <= s.x + s.w + 10 && y >= s.y - 10 && y <= s.y + s.h + 10);
          if (i >= 0) onSlot(i);
        })
      }
    />
  );
}

/** Готова картинка, щоб зберегти чи переслати */
export async function memeBlob(m: Src): Promise<Blob | null> {
  await loadFonts();
  const cv = document.createElement("canvas");
  cv.width = MEM.w * 1.5;
  cv.height = MEM.h * 1.5;
  const g = cv.getContext("2d")!;
  g.scale(1.5, 1.5);
  paintMeme(g, { tpl: m.tpl, texts: m.texts, photo: m.url ? await picture(m.url) : null } satisfies MemPaint);
  return new Promise((done) => cv.toBlob(done, "image/png"));
}
