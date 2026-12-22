import { useState } from "react";
import { motion } from "framer-motion";
import { PP_METER_MAX, PP_BOOST_MAX, ppImagePath, type PPPicture, type PPSlide } from "@vechirka/shared";
import { serverUrl } from "../../lib/colyseus";

/** Фото з відкритої бібліотеки. Поки вантажиться — легкий «скелетон»; підпис автора й ліцензії — обов'язковий */
export function Photo({ picture, credit = true, className = "" }: { picture: PPPicture; credit?: boolean; className?: string }) {
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const src = `${serverUrl()}${ppImagePath(picture.id)}`;
  return (
    <div className={`relative h-full w-full overflow-hidden bg-ink/10 ${className}`}>
      {/* Тло — та сама картинка, розмита: без сірих смуг, коли пропорції не збігаються */}
      {state === "ok" && <img src={src} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-xl" />}
      {state === "loading" && <div className="absolute inset-0 animate-pulse bg-ink/10" />}
      {state === "error" && <div className="absolute inset-0 flex items-center justify-center text-5xl">🖼️</div>}
      <motion.img
        src={src}
        alt={picture.title}
        draggable={false}
        onLoad={() => setState("ok")}
        onError={() => setState("error")}
        initial={{ opacity: 0, scale: 1.04 }}
        animate={state === "ok" ? { opacity: 1, scale: 1 } : { opacity: 0 }}
        transition={{ duration: 0.35 }}
        className="relative h-full w-full object-contain"
      />
      {credit && (
        <div className="absolute right-0 bottom-0 max-w-full truncate rounded-tl-lg bg-ink/60 px-2 py-0.5 text-[0.65rem] font-bold text-cream/90">
          📷 {picture.credit}
        </div>
      )}
    </div>
  );
}

/** Слайд презентації: великий — на ТВ, малий — на телефоні */
export function Slide({ slide, title, size = "lg", number, total, byName }: { byName?: string; slide: PPSlide; title?: string | null; size?: "lg" | "sm" | "xs"; number?: number; total?: number }) {
  const lg = size === "lg";
  const xs = size === "xs";
  /** Класи тексту за розміром слайда: ТВ / телефон / мініатюра */
  const t = (big: string, small: string, tiny: string) => (lg ? big : xs ? tiny : small);
  let body: React.ReactNode;
  switch (slide.kind) {
    case "greet":
      body = (
        <div className="flex flex-col items-center gap-2 text-center">
          <div className={`font-display font-black ${t("text-8xl", "text-3xl", "text-sm")}`}>Добрий вечір! 👋</div>
          <div className={`font-bold text-ink/70 ${t("text-4xl", "text-lg", "text-[0.55rem]")}`}>Доповідач — {slide.text}</div>
        </div>
      );
      break;
    case "title":
      body = <div className={`font-display text-center font-black text-balance ${t("text-6xl leading-tight", "text-2xl", "text-xs leading-tight")}`}>{slide.text}</div>;
      break;
    case "text":
      body = (
        <div className={`flex items-center ${xs ? "gap-1" : "gap-4"} font-display font-black text-balance ${t("text-6xl leading-tight", "text-2xl", "text-xs leading-tight")}`}>
          <span className="text-grape">▸</span>
          <span>{slide.text}</span>
        </div>
      );
      break;
    case "picture":
      body = slide.picture ? <Photo key={slide.picture.id} picture={slide.picture} credit={lg} className="rounded-lg" /> : null;
      break;
    case "question":
      body = (
        <div className={`flex flex-col items-center text-center ${xs ? "gap-0.5" : "gap-4"}`}>
          <div className={`font-black text-buoy ${t("text-3xl", "text-sm", "text-[0.5rem]")}`}>🙋 Питання із залу</div>
          <div className={`font-display font-black text-balance ${t("text-6xl leading-tight", "text-2xl", "text-xs leading-tight")}`}>{slide.text}</div>
          {byName && <div className={`font-bold text-ink/70 ${t("text-3xl", "text-base", "text-[0.5rem]")}`}>питає {byName}</div>}
        </div>
      );
      break;
    case "thanks":
      body = (
        <div className="flex flex-col items-center gap-2 text-center">
          <div className={`font-display font-black ${t("text-8xl", "text-3xl", "text-sm")}`}>Дякую за увагу! 🙏</div>
          <div className={`font-bold text-ink/70 ${t("text-4xl", "text-lg", "text-[0.55rem]")}`}>Оплески вітаються</div>
        </div>
      );
      break;
  }
  return (
    <div className={`sticker relative flex aspect-video w-full flex-col overflow-hidden bg-cream text-ink ${lg ? "" : "!border-2"}`}>
      <div className={`flex items-center justify-between bg-grape font-black text-cream ${t("px-6 py-2 text-xl", "px-3 py-0.5 text-xs", "px-2 py-0 text-[0.5rem]")}`}>
        <span className="truncate">📊 {slide.kind === "title" || !title ? "Паверпоінтер" : title}</span>
        {number !== undefined && total !== undefined && (
          <span className="shrink-0 pl-3">
            {number}/{total}
          </span>
        )}
      </div>
      <div className={`flex min-h-0 flex-1 items-center justify-center ${slide.kind === "picture" ? (lg ? "p-3" : "p-1") : t("p-10", "p-3", "p-1.5")}`}>{body}</div>
    </div>
  );
}

/** Шкала залу: у режимі ажіотажу росте понад норму */
export function Meter({ meter, boost, vertical = true }: { meter: number; boost: boolean; vertical?: boolean }) {
  const top = boost ? PP_BOOST_MAX : PP_METER_MAX;
  const frac = Math.min(1, meter / top);
  const color = boost ? "var(--color-pink)" : meter >= 70 ? "var(--color-mint)" : meter >= 35 ? "var(--color-sun)" : "var(--color-buoy)";
  if (!vertical)
    return (
      <div className={`sticker-sm relative h-6 w-full overflow-hidden bg-night-3 ${boost ? "ring-4 ring-pink" : ""}`}>
        <motion.div className="absolute inset-y-0 left-0" style={{ background: color }} animate={{ width: `${frac * 100}%` }} transition={{ type: "spring", damping: 20 }} />
        {boost && <div className="absolute inset-0 flex items-center justify-center text-xs font-black text-ink">🔥 АЖІОТАЖ</div>}
      </div>
    );
  return (
    <div className="flex h-full flex-col items-center gap-2">
      <div className="font-display text-xl font-black">{boost ? "🔥" : "🎚️"}</div>
      <motion.div
        animate={{ height: boost ? "100%" : "80%" }}
        className={`sticker-sm relative w-16 overflow-hidden bg-night-3 ${boost ? "ring-4 ring-pink" : ""}`}
        data-testid="meter"
      >
        <motion.div className="absolute inset-x-0 bottom-0" style={{ background: color }} animate={{ height: `${frac * 100}%` }} transition={{ type: "spring", damping: 20 }} />
      </motion.div>
      <div className="font-display text-2xl font-black">{meter}</div>
    </div>
  );
}

/** Графік реакції залу за весь виступ */
export function Graph({ history, height = 120 }: { history: number[]; height?: number }) {
  const w = 600;
  const h = height;
  const n = Math.max(2, history.length);
  const y = (v: number) => h - (v / PP_BOOST_MAX) * (h - 6) - 3;
  const pts = history.map((v, i) => `${(i / (n - 1)) * w},${y(v)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="w-full" style={{ height }}>
      <line x1={0} x2={w} y1={y(PP_METER_MAX)} y2={y(PP_METER_MAX)} stroke="var(--color-pink)" strokeDasharray="8 6" strokeWidth={2} />
      <line x1={0} x2={w} y1={y(0)} y2={y(0)} stroke="var(--color-cream)" strokeOpacity={0.3} strokeWidth={2} />
      {history.length > 1 && (
        <>
          <polygon points={`0,${h} ${pts} ${((history.length - 1) / (n - 1)) * w},${h}`} fill="var(--color-mint)" fillOpacity={0.25} />
          <polyline points={pts} fill="none" stroke="var(--color-mint)" strokeWidth={4} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </>
      )}
    </svg>
  );
}

export const SLIDE_NAMES: Record<PPSlide["kind"], string> = {
  greet: "вітання",
  title: "заголовок",
  picture: "картинка",
  text: "текст",
  question: "питання із залу",
  thanks: "подяка",
};
