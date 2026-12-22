/** Ролик: чотири кадри — біда, продукт, порятунок і фінальний напис */
import { useMemo, type CSSProperties } from "react";
import { motion } from "framer-motion";
import { adScript, adSyllables, getAdGenre, type AdShowPlan, type AdView } from "@vechirka/shared";
import { jingleSyllableTimes } from "../../lib/jingle";
import { Actor } from "./actors";
import { Pack, hashOf } from "./Pack";
import { SETS } from "./sets";
import "./film.css";

export type Shot = "title" | "problem" | "product" | "slogan" | "outro";

export function shotAt(plan: AdShowPlan, t: number): Shot {
  if (t >= plan.outroAt) return "outro";
  if (t >= plan.sloganAt) return "slogan";
  if (t >= plan.productAt) return "product";
  if (t >= plan.speechAt) return "problem";
  return "title";
}

/** Розмір напису від ширини кадру: довшому — менший, а найдовше слово має влізти в рядок завширшки width */
const cq = (text: string, big: number, small: number, from = 12, to = 60, width = 0): CSSProperties => {
  const k = Math.min(1, Math.max(0, (text.length - from) / (to - from)));
  const longest = Math.max(1, ...text.split(/\s+/).map((w) => w.length));
  const size = Math.min(big + (small - big) * k, width ? width / (longest * 0.86) : 99);
  return { fontSize: `${size.toFixed(2)}cqw`, lineHeight: 1.08 };
};
const outline = { WebkitTextStroke: "0.55cqw #20141a", paintOrder: "stroke fill" } as CSSProperties;
const price = (s: string) => `${[99, 199, 333, 777, 999, 555][hashOf(s) % 6]} ₴`;

const Rays = ({ color }: { color: string }) => (
  <g className="ad-spin">
    {Array.from({ length: 14 }, (_, i) => (
      <path key={i} d="M800 450L720-700H880Z" fill={color} opacity={0.5} transform={`rotate(${(i * 360) / 14} 800 450)`} />
    ))}
  </g>
);

export function Film({ ad, plan, t, still }: { ad: AdView; plan: AdShowPlan; t: number; still?: boolean }) {
  const shot = shotAt(plan, t);
  const genre = getAdGenre(ad.genre);
  const script = adScript(ad);
  const set = useMemo(() => SETS[ad.music], [ad.music]);
  const grey = !genre && (shot === "title" || shot === "problem");
  const words = ad.slogan.split(/\s+/).filter(Boolean);
  // Слоган з'являється слово за словом у темпі диктора
  const sloganShare = script.slogan.length ? ad.slogan.length / script.slogan.length : 1;
  const sayFor = Math.max(1, (plan.fineAt - plan.sloganAt) * sloganShare);
  const shown = still ? words.length : Math.min(words.length, Math.floor(((t - plan.sloganAt) / sayFor) * words.length) + 1);
  const syl = adSyllables(ad.product);
  const lit = still ? 99 : jingleSyllableTimes(ad.music, syl.length).filter((x) => t - plan.outroAt >= x).length;
  let k = 0;
  const sung = ad.product.split(/\s+/).map((w) => adSyllables(w, 99).map((part) => ({ part, i: k++ })));
  const spring = { type: "spring", damping: 13, stiffness: 170 } as const;

  return (
    <div className="ad-film w-full rounded-2xl" style={{ containerType: "inline-size" }} data-shot={shot}>
      <svg viewBox="0 0 1600 900" className={`ad-stage ${grey ? "ad-before" : ""}`} preserveAspectRatio="xMidYMid slice">
        <g>{set}</g>
        {genre?.id === "horror" && <rect width={1600} height={900} fill="#0a0512" opacity={0.45} />}
        {(shot === "product" || shot === "outro") && <Rays color={shot === "product" ? "#fff6c9" : "#ffd34d"} />}

        {(shot === "title" || shot === "problem") && (
          <g transform="translate(560 262) scale(1.5)">
            <Actor id={ad.actor} mood={genre ? "wow" : "sad"} talk={shot === "problem" && !still} />
          </g>
        )}
        {shot === "product" && (
          <>
            <motion.g key="wow" initial={{ x: -260 }} animate={{ x: 0 }} transition={spring}>
              <g transform="translate(110 408) scale(1.18)">
                <Actor id={ad.actor} mood="wow" />
              </g>
            </motion.g>
            <motion.g key="pack" initial={still ? false : { y: -900, rotate: -30 }} animate={{ y: 0, rotate: 5 }} transition={spring}>
              <g transform="translate(930 210) scale(1.95)">
                <Pack name={ad.product} />
              </g>
            </motion.g>
          </>
        )}
        {shot === "slogan" && (
          <>
            <motion.g key="joy" initial={still ? false : { x: 300 }} animate={{ x: 0 }} transition={spring}>
              <g transform="translate(1080 330) scale(1.32)">
                <Actor id={ad.actor} mood="happy" talk={!still && t < plan.fineAt} />
              </g>
            </motion.g>
            <g className="ad-bob" style={{ animationDelay: "-0.35s" }}>
              <g transform="translate(70 540) scale(0.96) rotate(-5)">
                <Pack name={ad.product} />
              </g>
            </g>
          </>
        )}
        {shot === "outro" && (
          <motion.g key="shot" initial={still ? false : { scale: 0.3 }} animate={{ scale: 1 }} transition={spring}>
            <g className="ad-bob">
              <g transform="translate(120 270) scale(1.75) rotate(-4)">
                <Pack name={ad.product} />
              </g>
            </g>
          </motion.g>
        )}
      </svg>

      {/* Написи — поверх кадру */}
      {shot === "title" && (
        <motion.div initial={{ opacity: 0, scale: 1.5 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.25 }} className="absolute inset-0 grid place-items-center">
          <div className="font-display rounded-[1cqw] bg-[#20141a] px-[4cqw] py-[2cqw] text-center font-black text-[#ffd34d]" style={{ fontSize: "6cqw", lineHeight: 1.1 }}>
            {genre ? genre.title : "Знайома картина?"}
          </div>
        </motion.div>
      )}
      {shot === "problem" && (
        <>
          <div className="absolute inset-x-[5%] bottom-[5%] rounded-[1cqw] bg-[#20141a]/90 px-[3cqw] py-[1.6cqw] text-center font-black text-white" style={cq(script.problem, 5, 3.6, 20, 90)}>
            {script.problem}
          </div>
          {!genre && t > plan.speechAt + (plan.productAt - plan.speechAt) * 0.55 && (
            <motion.svg initial={{ scale: 3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.18 }} viewBox="0 0 100 100" className="absolute top-[7%] right-[8%] w-[17%]">
              <path d="M14 16L86 84M86 16L14 84" stroke="#fff" strokeWidth={24} strokeLinecap="round" />
              <path d="M14 16L86 84M86 16L14 84" stroke="#e5262b" strokeWidth={16} strokeLinecap="round" />
            </motion.svg>
          )}
        </>
      )}
      {shot === "product" && (
        <div className="absolute top-[6%] left-[4%] w-[52%]">
          <div className="font-display font-black text-[#ffd34d]" style={{ ...cq(ad.product, 7.6, 4.8, 10, 40, 52), ...outline }}>
            {ad.product}
          </div>
          {ad.audience && (
            <div className="mt-[1cqw] inline-block rounded-[0.7cqw] bg-[#20141a] px-[1.6cqw] py-[0.6cqw] font-black text-white" style={cq(ad.audience, 3.2, 2.5, 16, 46)}>
              {ad.audience}
            </div>
          )}
        </div>
      )}
      {shot === "slogan" && (
        <div className="font-display absolute top-[7%] left-[5%] w-[66%] font-black text-white" style={{ ...cq(ad.slogan, 7.4, 4, 14, 84, 66), ...outline }}>
          {words.slice(0, Math.max(0, shown)).map((w, i) => (
            <motion.span key={i} initial={still ? false : { opacity: 0, y: "0.5em" }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.16 }} className="mr-[0.26em] inline-block align-bottom">
              {ad.edit?.word === i ? <Edited from={ad.edit.from} to={w} /> : w}
            </motion.span>
          ))}
        </div>
      )}
      {shot === "outro" && (
        <div className="absolute inset-y-0 right-[4%] flex w-[56%] flex-col justify-center gap-[2cqw]">
          <div className="font-display flex flex-wrap gap-x-[0.3em] font-black" style={{ ...cq(ad.product, 8.4, 5.2, 10, 40, 56), ...outline }} data-testid="ad-syllables">
            {sung.map((w, wi) => (
              <span key={wi} className="inline-flex">
                {w.map(({ part, i }) => (
                  <motion.span key={i} animate={{ y: !still && i === lit - 1 && lit < syl.length ? "-0.22em" : 0 }} transition={{ duration: 0.08 }} style={{ color: lit > i || lit >= syl.length ? "#ffd34d" : "#fff" }}>
                    {part}
                  </motion.span>
                ))}
              </span>
            ))}
          </div>
          <div className="font-display flex -rotate-2 items-center gap-[1.6cqw] self-start rounded-[1cqw] bg-[#e5262b] px-[2.2cqw] py-[1cqw] font-black text-white" style={{ fontSize: "4.4cqw", lineHeight: 1 }}>
            <span className="opacity-70" style={{ fontSize: "2.6cqw", textDecoration: "line-through" }}>
              100 500 ₴
            </span>
            {price(ad.product)}
          </div>
        </div>
      )}
      {ad.fine && t >= plan.fineAt && (
        <div className="absolute inset-x-0 bottom-0 bg-[#20141a]/90 px-[2cqw] py-[0.8cqw] text-center font-bold text-white" style={{ fontSize: "2.1cqw", lineHeight: 1.2 }}>
          * {ad.fine}
        </div>
      )}
      {genre && shot !== "title" && (
        <div className="absolute top-[3%] right-[2.5%] rounded-[0.6cqw] bg-[#20141a]/85 px-[1.4cqw] py-[0.5cqw] font-black text-white" style={{ fontSize: "1.9cqw" }}>
          {genre.title}
        </div>
      )}
    </div>
  );
}

/** Правка замовника: старе слово закреслено червоним, нове — теж червоним */
function Edited({ from, to }: { from: string; to: string }) {
  return (
    <span className="inline-flex flex-col align-bottom">
      <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.25 }} className="whitespace-nowrap text-white" style={{ fontSize: "0.55em", textDecoration: "line-through", textDecorationColor: "#ff2b30", textDecorationThickness: "0.16em" }}>
        {from}
      </motion.span>
      <span style={{ color: "#ff5a4e" }}>{to}</span>
    </span>
  );
}
