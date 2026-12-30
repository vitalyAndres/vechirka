import type { CSSProperties } from "react";
import { CURSE_NPC, CURSE_NPC_NAME, type CurseFx } from "@vechirka/shared";
import { Avatar } from "../../components/Avatar";
import type { PlayerView } from "../../lib/types";
import { Person } from "../sms/Chat";
import { Beast, Hex, Robe, WizardHat } from "./Magic";

const INK = "#1d1a26";
const st = { stroke: INK, strokeWidth: 5, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };

/** Галявина на світанку: туман, два дерева й ворона, яка вже чекає */
export function Dawn({ caw }: { caw?: boolean }) {
  return (
    <svg viewBox="0 0 1180 520" preserveAspectRatio="xMidYMax slice" className="cu-dawn" aria-hidden>
      <rect width="1180" height="520" fill="#f3b48b" />
      <path d="M0 0h1180v150Q880 110 590 140T0 120z" fill="#b5a4bd" />
      <path d="M0 110q300 40 590 24t590 10v70q-300-30-590-8T0 190z" fill="#c78f91" />
      <circle cx="590" cy="318" r="86" fill="#ffe2a8" />
      <path d="M0 330q160-56 330-26t300-8 280 6 270-20v238H0z" fill="#8a7a86" />
      <path d="M0 372q220-34 470-10t710-14v172H0z" fill="#5f6b62" />
      <path d="M0 420q300-26 620-8t560-10v118H0z" fill="#46584a" />
      <path d="M0 356q240-22 520-2t660-12v26q-300 14-620 2T0 384z" fill="#f7d9c4" opacity=".5" />
      <g fill="none" stroke="#3a3140" strokeLinecap="round">
        <path d="M46 440Q58 300 40 176M44 300q-26-40-52-50M46 250q30-44 74-52M42 196q-8-50-34-76M42 186q20-40 46-58" strokeWidth="14" />
        <path d="M1130 440q-14-150 6-268M1132 290q34-30 60-34M1130 240q-36-40-84-42M1136 176q-4-46-30-74" strokeWidth="14" />
      </g>
      <g className={caw ? "cu-caw" : ""}>
        <path d="M1040 196q-4-30 26-32 8-18 24-12l16 8-14 6q-2 26-26 32l-34 14z" fill={INK} />
        <circle cx="1084" cy="160" r="3" fill="#ffe2a8" />
      </g>
    </svg>
  );
}

const COAT = ["#2f4858", "#7a2f3b"];

/** Дуелянт у фраку: голова — аватар гравця, у руці рупор */
export function Duelist({
  p,
  id,
  side,
  state,
  px,
  magic,
  fx = null,
  hatless,
  sooty,
}: {
  p: PlayerView | undefined;
  id: string;
  side: "left" | "right";
  state: "stand" | "shout" | "hurt" | "down";
  /** Розмір одиниці сцени */
  px: number;
  magic?: boolean;
  /** Яке заклинання зараз діє на цю постать */
  fx?: CurseFx | null;
  /** Капелюх здуло */
  hatless?: boolean;
  /** Щойно вибухнуло в руках */
  sooty?: boolean;
}) {
  const right = side === "right";
  return (
    <div className="cu-man" data-side={side} data-state={state} data-magic={magic} data-fx={fx ?? undefined} data-hatless={hatless} data-soot={sooty} style={{ "--flip": right ? -1 : 1 } as CSSProperties} data-testid={`duelist-${side}`}>
      <div className="cu-man-in">
        {fx === "toad" || fx === "doom" ? (
          <Beast fx={fx} />
        ) : magic ? (
          <Robe right={right} bare={fx === "pants"} cast={state === "shout"} />
        ) : (
        <svg viewBox="0 0 220 300" className="cu-body" aria-hidden>
          <g transform={right ? "translate(220 0) scale(-1 1)" : undefined} {...st}>
            <path d="M80 210l-10 78h30l8-60 8 60h30l-10-78z" fill="#33303d" />
            <path d="M62 288q-14 0-14 10h48v-10zM116 288v10h48q0-10-14-10z" fill={INK} />
            <path d="M60 232q-10-86 20-100 28-10 56 0 30 14 20 100l-26 18-22-44-22 44z" fill={COAT[right ? 1 : 0]} />
            <path d="M92 130l16 40 16-40z" fill="#f7efe0" />
            <path d="M94 134l14 8 14-8v16l-14-8-14 8z" fill="#c9a13b" strokeWidth={3.5} />
            <circle cx="108" cy="190" r="3.5" fill="#c9a13b" strokeWidth={2} />
            <path d="M74 150q-22 34-6 62" fill="none" stroke={INK} strokeWidth="24" />
            <path d="M74 150q-22 34-6 62" fill="none" stroke={COAT[right ? 1 : 0]} strokeWidth="15" />
            <g className="cu-arm">
              <path d="M140 150q18 6 22-26" fill="none" stroke={INK} strokeWidth="24" />
              <path d="M140 150q18 6 22-26" fill="none" stroke={COAT[right ? 1 : 0]} strokeWidth="15" />
              <path d="M150 96l12-2 46-26v66l-46-22-12-2z" fill="#d9a03c" />
              <path d="M208 66q10 34 0 70-10-36 0-70z" fill="#8a5a1c" strokeWidth={4} />
            </g>
          </g>
        </svg>
        )}
        <span className="cu-face">{id === CURSE_NPC ? <Zoya /> : p && px > 0 && <Avatar avatar={p.avatar} size={px * 92} />}</span>
        {magic ? (
          <WizardHat right={right} />
        ) : (
        <svg viewBox="0 0 120 74" className="cu-hat" aria-hidden>
          <g {...st}>
            <path d="M28 58L24 8q36-8 72 0l-4 50z" fill="#2a2634" />
            <path d="M27 44q33 8 66 0l-1 14q-32 8-64 0z" fill={right ? "#c9a13b" : "#b5483c"} strokeWidth={4} />
            <path d="M6 58q54 18 108 0 2 10-10 12-44 8-88 0-12-2-10-12z" fill="#2a2634" />
          </g>
        </svg>
        )}
        {fx && <Hex fx={fx} />}
      </div>
    </div>
  );
}

export const Zoya = () => (
  <span className="cu-zoya">
    <Person p={{ name: "Зоя", g: "f" }} bare />
  </span>
);

export const fighterName = (id: string, byId: Map<string, PlayerView>) => (id === CURSE_NPC ? CURSE_NPC_NAME : (byId.get(id)?.name ?? "?"));

export const Target = ({ className = "" }: { className?: string }) => (
  <svg viewBox="0 0 20 20" className={`cu-target ${className}`} aria-hidden>
    <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="2.4" />
    <circle cx="10" cy="10" r="3" fill="currentColor" />
  </svg>
);
