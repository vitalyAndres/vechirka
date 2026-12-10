import { motion } from "framer-motion";
import { PP_METER_MAX, PP_BOOST_MAX, type PPPicture, type PPSlide } from "@vechirka/shared";

const CHART_COLORS = ["var(--color-grape)", "var(--color-sky)", "var(--color-pink)", "var(--color-mint)", "var(--color-tangerine)", "var(--color-sun)", "var(--color-lime)"];

/** Діаграма без підписів: що вона означає — вирішує спікер */
export function Chart({ picture }: { picture: Extract<PPPicture, { type: "chart" }> }) {
  const { values, chart } = picture;
  const max = Math.max(...values, 1);
  if (chart === "pie") {
    const total = values.reduce((s, v) => s + v, 0);
    let a = -Math.PI / 2;
    return (
      <svg viewBox="-110 -110 220 220" className="h-full max-h-full w-auto">
        {values.map((v, i) => {
          const da = (v / total) * Math.PI * 2;
          const [x1, y1] = [Math.cos(a) * 100, Math.sin(a) * 100];
          a += da;
          const [x2, y2] = [Math.cos(a) * 100, Math.sin(a) * 100];
          return (
            <path
              key={i}
              d={`M0 0 L${x1} ${y1} A100 100 0 ${da > Math.PI ? 1 : 0} 1 ${x2} ${y2} Z`}
              fill={CHART_COLORS[i % CHART_COLORS.length]}
              stroke="var(--color-ink)"
              strokeWidth={4}
            />
          );
        })}
      </svg>
    );
  }
  const w = 300;
  const h = 170;
  const step = w / values.length;
  if (chart === "line") {
    const pts = values.map((v, i) => [step * i + step / 2, h - (v / max) * (h - 15)] as const);
    return (
      <svg viewBox={`0 0 ${w} ${h + 6}`} className="h-full w-full">
        <line x1={0} y1={h} x2={w} y2={h} stroke="var(--color-ink)" strokeWidth={4} />
        <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke="var(--color-grape)" strokeWidth={6} strokeLinejoin="round" />
        {pts.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={8} fill="var(--color-sun)" stroke="var(--color-ink)" strokeWidth={3} />
        ))}
      </svg>
    );
  }
  return (
    <svg viewBox={`0 0 ${w} ${h + 6}`} className="h-full w-full">
      {values.map((v, i) => {
        const bh = (v / max) * (h - 10);
        return (
          <rect
            key={i}
            x={step * i + step * 0.15}
            y={h - bh}
            width={step * 0.7}
            height={bh}
            rx={4}
            fill={CHART_COLORS[i % CHART_COLORS.length]}
            stroke="var(--color-ink)"
            strokeWidth={3}
          />
        );
      })}
      <line x1={0} y1={h} x2={w} y2={h} stroke="var(--color-ink)" strokeWidth={4} />
    </svg>
  );
}

function Picture({ picture, size }: { picture: PPPicture; size: "lg" | "sm" }) {
  if (picture.type === "chart") return <Chart picture={picture} />;
  return (
    <div className={`flex items-center justify-center gap-[0.2em] leading-none ${size === "lg" ? "text-[9rem]" : "text-5xl"}`}>
      {[...new Intl.Segmenter().segment(picture.emoji)].map((s, i) => (
        <motion.span key={i} initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ delay: 0.15 * i, type: "spring", damping: 10 }}>
          {s.segment}
        </motion.span>
      ))}
    </div>
  );
}

/** Слайд презентації: великий — на ТВ, малий — на телефоні */
export function Slide({ slide, title, size = "lg", number, total }: { slide: PPSlide; title?: string | null; size?: "lg" | "sm"; number?: number; total?: number }) {
  const lg = size === "lg";
  let body: React.ReactNode;
  switch (slide.kind) {
    case "greet":
      body = (
        <div className="flex flex-col items-center gap-2 text-center">
          <div className={`font-display font-black ${lg ? "text-8xl" : "text-3xl"}`}>Добрий вечір! 👋</div>
          <div className={`font-bold text-ink/70 ${lg ? "text-4xl" : "text-lg"}`}>Доповідач — {slide.text}</div>
        </div>
      );
      break;
    case "title":
      body = <div className={`font-display text-center font-black text-balance ${lg ? "text-6xl leading-tight" : "text-2xl"}`}>{slide.text}</div>;
      break;
    case "text":
      body = (
        <div className={`flex items-center gap-4 font-display font-black text-balance ${lg ? "text-6xl leading-tight" : "text-2xl"}`}>
          <span className="text-grape">▸</span>
          <span>{slide.text}</span>
        </div>
      );
      break;
    case "picture":
      body = slide.picture ? <Picture picture={slide.picture} size={size} /> : null;
      break;
    case "thanks":
      body = (
        <div className="flex flex-col items-center gap-2 text-center">
          <div className={`font-display font-black ${lg ? "text-8xl" : "text-3xl"}`}>Дякую за увагу! 🙏</div>
          <div className={`font-bold text-ink/70 ${lg ? "text-4xl" : "text-lg"}`}>Питання?</div>
        </div>
      );
      break;
  }
  return (
    <div className={`sticker relative flex aspect-video w-full flex-col overflow-hidden bg-cream text-ink ${lg ? "" : "!border-2"}`}>
      <div className={`flex items-center justify-between bg-grape font-black text-cream ${lg ? "px-6 py-2 text-xl" : "px-3 py-0.5 text-xs"}`}>
        <span className="truncate">📊 {slide.kind === "title" || !title ? "Паверпоінтер" : title}</span>
        {number !== undefined && total !== undefined && (
          <span className="shrink-0 pl-3">
            {number}/{total}
          </span>
        )}
      </div>
      <div className={`flex min-h-0 flex-1 items-center justify-center ${lg ? "p-10" : "p-3"}`}>{body}</div>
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
  thanks: "подяка",
};
