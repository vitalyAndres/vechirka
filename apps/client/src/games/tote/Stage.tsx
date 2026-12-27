import { useEffect, useRef } from "react";
import type { Room } from "@colyseus/sdk";
import { GameMsg, TT, TT_BOTS, TT_FLAG, TT_HIT, TT_ITEM_LIST, TT_VIEW, ttScreenY, type TtArena, type TtBotId, type TtFrame, type TtHit } from "@vechirka/shared";
import { sfx } from "../../lib/sfx";
import { BotArt, INK, ItemArt, TT_NUM } from "./Bots";

const DELAY = 50;
/** Наскільки гараж виходить за поле, щоб дістати до країв екрана */
const OUT = 420;
const FACE = '"Unbounded Variable", "Rubik Variable", system-ui, sans-serif';
const calmNow = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const POOL = 18;
/** Глядачі за огорожею: сталі, щоб не мерехтіли */
const CROWD = Array.from({ length: 45 }, (_, i) => ({ x: -385 + i * 45 + ((i * 17) % 13), h: 34 + ((i * 29) % 21), r: 15 + ((i * 7) % 6), c: ["#3b322c", "#443930", "#352d29"][i % 3], hat: i % 5 === 2 }));

interface Spark { x: number; y: number; vx: number; vy: number; born: number; life: number; color: string; r: number; g: number }
interface Ring { x: number; y: number; born: number; life: number; color: string; to: number }
interface Pop { x: number; y: number; born: number; text: string; color: string; size: number }

/** Гараж із чотирма бійцями. Кадри бою надходять 30 разів на секунду, проміжки домальовуємо самі */
export function Stage({ room, arena, bots }: { room: Room; arena: TtArena; bots: TtBotId[] }) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const layer = useRef<SVGGElement>(null);
  const key = bots.join();

  useEffect(() => {
    const el = canvas.current!;
    const c = el.getContext("2d")!;
    const floor = layer.current!;
    const pick = <T extends Element>(q: string) => floor.parentElement!.querySelector<T>(q);
    const bodies = [0, 1, 2, 3].map((i) => pick<SVGGElement>(`[data-bot="${i}"]`)!);
    const things = Array.from({ length: POOL }, (_, i) => pick<SVGGElement>(`[data-thing="${i}"]`)!);
    const wheel = pick<SVGGElement>("[data-wheel]");
    const press = pick<SVGGElement>("[data-press]");
    const mark = pick<SVGGElement>("[data-mark]");
    const frames: TtFrame[] = [];
    let queue: { t: number; e: TtHit }[] = [];
    let offset: number | null = null;
    let sparks: Spark[] = [];
    let rings: Ring[] = [];
    let pops: Pop[] = [];
    const heard = new Map<string, number>();
    const hurtAt = [0, 0, 0, 0];
    let order = "";
    let slam = 0;
    let slamAt = [600, 320];
    let smokeAt = 0;
    let raf = 0;

    const off = room.onMessage(GameMsg.Frame, (f: TtFrame) => {
      if (!f.b) return;
      const sample = performance.now() - f.t;
      offset = offset === null ? sample : Math.min(offset + 0.05, sample);
      if (frames.length && f.t < frames[frames.length - 1].t) frames.length = 0;
      frames.push(f);
      if (frames.length > 40) frames.shift();
      for (const e of f.e) queue.push({ t: f.t, e });
      (window as unknown as { __tote?: TtFrame }).__tote = f;
    });

    const play = (name: string, gap: number, fn: () => void) => {
      const now = performance.now();
      if (now - (heard.get(name) ?? 0) < gap) return;
      heard.set(name, now);
      fn();
    };
    const spray = (x: number, y: number, colors: string[], n: number, v: number, g = 700, r = 5) => {
      if (calmNow()) return;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = v * (0.3 + Math.random() * 0.7);
        sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - v * 0.3, born: performance.now(), life: 300 + Math.random() * 350, color: colors[i % colors.length], r: r * (0.5 + Math.random() * 0.8), g });
      }
    };
    const ring = (x: number, y: number, color: string, to: number, life = 350) => rings.push({ x, y, color, to, life, born: performance.now() });
    const pop = (x: number, y: number, text: string, color: string, size: number) => pops.push({ x: Math.max(30 + text.length * size * 0.36, Math.min(TT_VIEW.w - 30 - text.length * size * 0.36, x)), y, text, color, size, born: performance.now() });
    const shake = (px: number) => !calmNow() && root.current?.animate([0, -1, 0.8, -0.5, 0].map((k) => ({ transform: `translate(${k * px}px, ${k * px * 0.5}px)` })), { duration: 260 });

    const effect = ([type, wx, wy, who, value]: TtHit) => {
      const H = TT_HIT;
      const x = wx;
      const y = ttScreenY(wy) - 45;
      if (value > 0 && who >= 0 && type <= H.bite) hurtAt[who] = performance.now();
      switch (type) {
        case H.bang:
          spray(x, y, ["#fff", "#ffd84d"], 8, 300);
          ring(x, y, "#fff", 60, 220);
          return play("bang", 90, () => sfx.metalHit(0.9));
        case H.clang:
          spray(x, y, ["#ffd84d"], 6, 240);
          return play("clang", 120, () => sfx.clank());
        case H.cut:
          spray(x, y, ["#ffd84d", "#ff9a3c", "#fff"], 7, 380);
          return play("cut", 170, () => sfx.metalHit(0.35));
        case H.toss:
          ring(x, y + 40, "#ffd84d", 90, 300);
          return play("toss", 150, () => sfx.boing());
        case H.burn:
          spray(x, y, ["#ff9a3c", "#ffd84d"], 3, 160, -300);
          return play("burn", 260, () => sfx.hiss());
        case H.pea:
          spray(x, y, ["#8cc152"], 5, 220);
          return play("pea", 60, () => sfx.wall());
        case H.spin:
          spray(x, y, ["#fff", "#c9b3ff"], 10, 420);
          return play("spin", 90, () => sfx.metalHit(0.7));
        case H.ram:
          spray(x, y, ["#fff", "#ffd84d"], 16, 520);
          ring(x, y, "#fff", 100, 300);
          shake(7);
          return play("ram", 90, () => sfx.thud(1));
        case H.zap:
          if (value === 150) ring(x, y, "#9fdcff", 165, 330);
          else spray(x, y, ["#bfe9ff", "#fff"], 8, 300, 0);
          return play("zap", 250, () => sfx.ricochet());
        case H.prick:
          spray(x, y, ["#3d8a63", "#fff"], 6, 260);
          return play("prick", 90, () => sfx.peck());
        case H.bite:
          return play("bite", 110, () => sfx.knock());
        case H.dodge:
          return play("dodge", 700, () => pop(x, y - 40, "мимо", "#f3e6c4", 24));
        case H.decoy:
          spray(x, y, ["#e9d29b", "#b98a55"], 4, 220);
          return play("decoy", 130, () => sfx.thud(0.4));
        case H.swing:
          return play("swing", 60, () => sfx.pop());
        case H.boom:
          ring(x, y, "#ffd84d", 200, 480);
          ring(x, y, "#fff", 120, 300);
          spray(x, y, ["#ff7a2b", "#ffd84d", "#4a433d"], 46, 700, 600, 11);
          shake(14);
          return play("boom", 120, () => sfx.boom());
        case H.heal:
          ring(x, y, "#7fd08a", 100, 500);
          pop(x, y - 60, "полагоджено", "#7fd08a", 30);
          return play("heal", 120, () => sfx.pickup());
        case H.rage:
          ring(x, y, "#ffb02e", 110, 500);
          pop(x, y - 60, "сказився!", "#ffb02e", 32);
          return play("rage", 120, () => sfx.horn());
        case H.bribe:
          pop(x, y - 60, "куплено", "#9ed08f", 32);
          return play("bribe", 120, () => sfx.coin());
        case H.land:
          ring(x, y + 45, INK, 50, 220);
          return play("land", 60, () => (TT_ITEM_LIST[value] === "oil" ? sfx.plop() : sfx.metalDrop(0.5)));
        case H.nails:
          spray(x, y, ["#c9cdd0", "#ffd84d"], 8, 300);
          return play("nails", 120, () => sfx.crack());
        case H.press:
          slam = performance.now();
          slamAt = [wx, wy];
          shake(16);
          spray(x, y + 40, ["#a79f8f", "#d8d0bf"], 26, 460);
          return play("press", 120, () => sfx.cannon());
        case H.fall:
          pop(x, y, "у яму!", "#f3e6c4", 40);
          return play("fall", 120, () => sfx.whoosh());
        case H.out:
          spray(x, y, [TT_BOTS[bots[who]].color, "#c9cdd0", "#4a433d"], 30, 560, 800, 9);
          ring(x, y, "#fff", 130, 400);
          pop(x, y - 70, `${TT_BOTS[bots[who]].name}: усе`, "#ff8d7a", 38);
          shake(9);
          return play("out", 150, () => sfx.metalDrop(1));
      }
    };

    const draw = () => {
      raf = requestAnimationFrame(draw);
      const now = performance.now();
      const calm = calmNow();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.round(el.clientWidth * dpr);
      const h = Math.round(el.clientHeight * dpr);
      if (!w || !h) return;
      if (el.width !== w || el.height !== h) [el.width, el.height] = [w, h];
      c.setTransform(w / TT_VIEW.w, 0, 0, w / TT_VIEW.w, 0, 0);
      c.clearRect(0, 0, TT_VIEW.w, TT_VIEW.h);
      const t = offset === null ? 0 : now - offset - DELAY;
      const due = queue.filter((q) => q.t <= t);
      if (due.length) {
        queue = queue.filter((q) => q.t > t);
        for (const q of due) effect(q.e);
      }
      if (frames.length) {
        let i = frames.length - 1;
        while (i > 0 && frames[i - 1].t > t) i--;
        const b = frames[i];
        const a = i > 0 ? frames[i - 1] : b;
        const k = a === b ? 1 : Math.max(0, Math.min(1, (t - a.t) / Math.max(1, b.t - a.t)));
        const depth: { y: number; id: string; node: SVGGElement }[] = [];
        b.b.forEach((q, n) => {
          const p = a.b[n] ?? q;
          const far = Math.hypot(p[0] - q[0], p[1] - q[1]) > 160;
          const x = far ? q[0] : lerp(p[0], q[0], k);
          const y = far ? q[1] : lerp(p[1], q[1], k);
          const z = far ? q[2] : lerp(p[2], q[2], k);
          const flags = q[5];
          const out = !!(flags & TT_FLAG.out);
          const held = flags & TT_FLAG.held ? 46 : 0;
          const node = bodies[n];
          const pitDead = out && arena === "pit" && ((x - TT.pit.x) / TT.pit.rx) ** 2 + ((y - TT.pit.y) / TT.pit.ry) ** 2 < 1;
          node.style.opacity = pitDead ? "0" : "1";
          node.setAttribute("transform", `translate(${x.toFixed(1)} ${ttScreenY(y).toFixed(1)})`);
          node.style.setProperty("--w", String(lerp(p[6], q[6], k) / 100));
          if (out) node.setAttribute("data-out", "1");
          else node.removeAttribute("data-out");
          const body = node.querySelector<SVGGElement>("[data-body]")!;
          const moving = Math.hypot(q[0] - p[0], q[1] - p[1]) > 1.4;
          const hop = !out && moving && !calm ? Math.abs(Math.sin(now / 75 + n)) * 4 : 0;
          const lean = out ? 84 : flags & TT_FLAG.dash ? 16 : z > 4 ? (now / 3) % 360 : flags & TT_FLAG.slip ? Math.sin(now / 80) * 14 : flags & TT_FLAG.stun ? Math.sin(now / 60) * 5 : 0;
          const up = z + held + hop + (out ? 16 : 0);
          body.setAttribute("transform", `translate(0 ${(-up).toFixed(1)}) scale(${q[3]} 1) rotate(${lean.toFixed(1)} 0 -45)`);
          body.style.filter = now - hurtAt[n] < 90 ? "brightness(1.9)" : out ? "grayscale(.8) brightness(.75)" : "none";
          const bar = node.querySelector<SVGGElement>("[data-hud]")!;
          bar.style.opacity = out ? "0" : "1";
          bar.setAttribute("transform", `translate(0 ${Math.max(20 - ttScreenY(y), -134 - z - held).toFixed(1)})`);
          node.querySelector<SVGRectElement>("[data-hp]")!.setAttribute("width", String(Math.max(0, q[4]) * 0.8));
          for (const [flag, name] of [[TT_FLAG.burn, "burn"], [TT_FLAG.rage, "rage"], [TT_FLAG.bribed, "bribed"], [TT_FLAG.stun, "stun"]] as const)
            node.querySelector<SVGGElement>(`[data-s=${name}]`)!.style.display = !out && flags & flag ? "" : "none";
          depth.push({ y: out ? y - 40 : y, id: `b${n}`, node });
        });
        things.forEach((node, n) => {
          const it = b.i[n];
          node.style.display = it ? "" : "none";
          if (!it) return;
          const [id, kind, x, y, fall] = it;
          const f = fall / 100;
          node.setAttribute("transform", `translate(${x} ${ttScreenY(y).toFixed(1)})`);
          if (node.dataset.kind !== String(kind)) {
            node.dataset.kind = String(kind);
            node.querySelector("use")!.setAttribute("href", `#tt-item-${kind}`);
          }
          node.querySelector("[data-air]")!.setAttribute("transform", `translate(0 ${(-f * f * 520).toFixed(1)}) rotate(${(f * 220).toFixed(0)} 0 -25)`);
          node.querySelector<SVGElement>("[data-shadow]")!.style.opacity = TT_ITEM_LIST[kind] === "oil" && !fall ? "0" : String(0.45 - f * 0.25);
          node.querySelector<SVGElement>("[data-field]")!.style.display = TT_ITEM_LIST[kind] === "magnet" && !fall ? "" : "none";
          depth.push({ y: TT_ITEM_LIST[kind] === "oil" ? -1 : y, id: `i${id}`, node });
        });
        depth.sort((p, q) => p.y - q.y);
        const next = depth.map((d) => d.id).join();
        if (next !== order) {
          order = next;
          for (const d of depth) floor.appendChild(d.node);
        }
        if (wheel) wheel.setAttribute("transform", `translate(${TT.wheel.x} ${ttScreenY(TT.wheel.y)}) scale(1 ${TT_VIEW.k}) rotate(${calm ? 0 : b.a})`);
        if (press && mark) {
          const s = b.s;
          const after = now - slam < 420;
          mark.style.display = s ? "" : "none";
          press.style.display = s || after ? "" : "none";
          if (s) {
            mark.setAttribute("transform", `translate(${s[0]} ${ttScreenY(s[1])}) scale(${1.25 - (s[2] / 100) * 0.25})`);
            press.setAttribute("transform", `translate(${s[0]} ${ttScreenY(s[1]) - 150 - s[2] * 3})`);
          } else if (after) press.setAttribute("transform", `translate(${slamAt[0]} ${ttScreenY(slamAt[1])})`);
        }
        for (const [x, y] of b.p) {
          c.beginPath();
          c.arc(x, ttScreenY(y) - 48, 8, 0, 6.3);
          c.fillStyle = "#8cc152";
          c.strokeStyle = INK;
          c.lineWidth = 3.5;
          c.fill();
          c.stroke();
        }
        // Хто ледь живий, той димить
        if (!calm && now - smokeAt > 90) {
          smokeAt = now;
          for (const q of b.b) if (q[4] < 32) sparks.push({ x: q[0] + (Math.random() - 0.5) * 30, y: ttScreenY(q[1]) - 80 - q[2], vx: 10, vy: -50, born: now, life: 900, color: q[4] <= 0 ? "#55504a" : "#8a8278", r: 8 + Math.random() * 7, g: -40 });
        }
      }
      sparks = sparks.filter((p) => now - p.born < p.life);
      for (const p of sparks) {
        const s = Math.max(0, now - p.born) / 1000;
        c.globalAlpha = Math.min(1, 1 - (now - p.born) / p.life) * 0.9;
        c.fillStyle = p.color;
        c.beginPath();
        c.arc(p.x + p.vx * s, p.y + p.vy * s + p.g * s * s * 0.5, p.r, 0, 6.3);
        c.fill();
      }
      rings = rings.filter((p) => now - p.born < p.life);
      for (const p of rings) {
        // Кільце могло народитися вже після початку цього кадру
        const k = Math.max(0, (now - p.born) / p.life);
        c.globalAlpha = 1 - k;
        c.strokeStyle = p.color;
        c.lineWidth = 10 * (1 - k) + 2;
        c.beginPath();
        c.ellipse(p.x, p.y, 14 + (p.to - 14) * k, (14 + (p.to - 14) * k) * 0.72, 0, 0, 6.3);
        c.stroke();
      }
      pops = pops.filter((p) => now - p.born < 1100);
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.lineJoin = "round";
      for (const p of pops) {
        const k = Math.max(0, (now - p.born) / 1100);
        c.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
        c.font = `900 ${p.size}px ${FACE}`;
        c.lineWidth = p.size * 0.26;
        c.strokeStyle = INK;
        const y = Math.max(28, p.y - (calm ? 0 : k * 40));
        c.strokeText(p.text, p.x, y);
        c.fillStyle = p.color;
        c.fillText(p.text, p.x, y);
      }
      c.globalAlpha = 1;
    };
    raf = requestAnimationFrame(draw);
    return () => {
      off();
      cancelAnimationFrame(raf);
    };
  }, [room, key, arena]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div ref={root} data-alb="tote-field" className="absolute inset-0">
      <svg viewBox={`0 0 ${TT_VIEW.w} ${TT_VIEW.h}`} className="tt-svg tt-live" aria-hidden>
        <defs>
          {TT_ITEM_LIST.map((k, i) => (
            <g key={k} id={`tt-item-${i}`}>
              <ItemArt kind={k} />
            </g>
          ))}
        </defs>
        <Garage arena={arena} />
        {arena === "press" && (
          <g data-mark style={{ display: "none" }}>
            <ellipse rx={TT.pressR} ry={TT.pressR * TT_VIEW.k} fill="#c8322b55" stroke="#c8322b" strokeWidth={7} strokeDasharray="22 13" />
          </g>
        )}
        <g ref={layer}>
          {Array.from({ length: POOL }, (_, i) => (
            <g key={`t${i}`} data-thing={i} style={{ display: "none" }}>
              <g data-field style={{ display: "none" }}>
                <ellipse className="tt-pull" cy={-10} rx={150} ry={90} fill="none" stroke="#c8322b" strokeWidth={6} />
              </g>
              <ellipse data-shadow rx={30} ry={11} fill={INK} opacity={0.4} />
              <g data-air>
                <use href="#tt-item-0" />
              </g>
            </g>
          ))}
          {bots.map((bot, i) => (
            <g key={`${i}-${bot}`} data-bot={i}>
              <ellipse rx={TT_BOTS[bot].r + 14} ry={(TT_BOTS[bot].r + 14) * 0.42} fill={INK} opacity={0.35} />
              <ellipse rx={TT_BOTS[bot].r + 12} ry={(TT_BOTS[bot].r + 12) * 0.42} fill="none" stroke={TT_NUM[i]} strokeWidth={6} />
              <g data-body>
                <BotArt bot={bot} />
                <g data-s="burn" style={{ display: "none" }}>
                  <path d="M-24 -78q-12-20 4-34 2 12 10 14-2-16 10-26 0 16 12 24 4-6 4-12 14 18-4 36z" fill="#f08a24" stroke={INK} strokeWidth={4} opacity={0.92} />
                </g>
              </g>
              <g data-hud>
                <rect x={-34} y={-7} width={82} height={14} rx={4} fill="#3a3532" stroke={INK} strokeWidth={4} />
                <rect data-hp x={-33} y={-6} width={80} height={12} rx={3} fill={TT_NUM[i]} />
                <circle cx={-44} r={14} fill={TT_NUM[i]} stroke={INK} strokeWidth={4} />
                <text x={-44} y={6} textAnchor="middle" fontSize={17} fill="#fff">
                  {i + 1}
                </text>
                <g data-s="rage" style={{ display: "none" }}>
                  <path d="M58 -14L46 4H56L51 18 68 -2H58z" fill="#ffb02e" stroke={INK} strokeWidth={3.5} strokeLinejoin="round" />
                </g>
                <g data-s="bribed" style={{ display: "none" }} transform="translate(0 -22) scale(.62)">
                  <ItemArt kind="bribe" />
                </g>
                <g data-s="stun" style={{ display: "none" }}>
                  {[-16, 4, 24].map((x, n) => (
                    <path key={x} transform={`translate(${x} ${n % 2 ? 22 : 17})`} d="M0 -8l2.4 5 5.4.6-4 3.8 1 5.4L0 4.2l-4.8 2.6 1-5.4-4-3.8 5.4-.6z" fill="#ffd84d" stroke={INK} strokeWidth={2} />
                  ))}
                </g>
              </g>
            </g>
          ))}
        </g>
        {arena === "press" && (
          <g data-press style={{ display: "none" }}>
            <path d="M-22 -30V-620H22V-30z" fill="#8f959a" stroke={INK} strokeWidth={6} />
            <path d={`M${-TT.pressR} -34V-6q${TT.pressR} ${TT.pressR * 0.85} ${TT.pressR * 2} 0V-34z`} fill="#d99a1c" stroke={INK} strokeWidth={6} />
            <ellipse cy={-34} rx={TT.pressR} ry={TT.pressR * 0.42} fill="#eab83f" stroke={INK} strokeWidth={6} />
          </g>
        )}
      </svg>
      <canvas ref={canvas} className="pointer-events-none absolute inset-0 h-full w-full" />
    </div>
  );
}

/** Стіна з гофри, глядачі, лампи й підлога з плямами */
function Garage({ arena }: { arena: TtArena }) {
  const { w, h, top, k } = TT_VIEW;
  return (
    <g>
      {/* Гараж ширший і вищий за поле: на ТВ він сягає країв екрана */}
      <rect x={-OUT} y={-OUT} width={w + OUT * 2} height={h + OUT} fill="#4a4038" />
      {Array.from({ length: 69 }, (_, i) => (
        <rect key={i} x={i * 30 - OUT - 20} y={-OUT} width={13} height={top + OUT} fill="#544940" />
      ))}
      {[-180, 210, 600, 990, 1380].map((x) => (
        <g key={x}>
          <path d={`M${x - 26} 20L${x - 210} ${top + 60}H${x + 210}L${x + 26} 20z`} fill="#ffe9ae" opacity={0.13} />
          <path d={`M${x} ${-OUT}V8M${x - 30} 24q30-30 60 0z`} fill="#2c2622" stroke={INK} strokeWidth={5} />
          <ellipse cx={x} cy={24} rx={26} ry={5} fill="#ffe9ae" />
        </g>
      ))}
      {CROWD.map((p) => (
        <g key={p.x} fill={p.c}>
          <path d={`M${p.x - 27} ${top}q0-${p.h * 0.72} 27-${p.h * 0.72}t27 ${p.h * 0.72}z`} />
          <circle cx={p.x} cy={top - p.h} r={p.r} />
          {p.hat && <path d={`M${p.x - p.r - 6} ${top - p.h - 5}h${p.r * 2 + 12}l-9-5q-2-13-${p.r - 3}-13t-${p.r - 3} 13z`} />}
        </g>
      ))}
      <rect x={-OUT} y={top - 12} width={w + OUT * 2} height={h - top + 12} fill="#8d8474" />
      <rect y={top - 12} width={w} height={h - top + 12} fill="#b3aa99" />
      {/* Старі плями й тріщини */}
      <g fill="#a0978660">
        <ellipse cx={300} cy={260} rx={120} ry={36} />
        <ellipse cx={860} cy={420} rx={150} ry={42} />
        <ellipse cx={560} cy={480} rx={70} ry={20} />
        <ellipse cx={1010} cy={210} rx={80} ry={22} />
      </g>
      <path d="M90 330l60 18 34-12 52 26M930 300l44-14 30 20 60-8M420 190l30 20 46-6" fill="none" stroke="#978d7c" strokeWidth={4} />
      {arena === "pit" && (
        <g>
          <ellipse cx={TT.pit.x} cy={ttScreenY(TT.pit.y)} rx={TT.pit.rx + 20} ry={(TT.pit.ry + 20) * k} fill="#d99a1c" stroke={INK} strokeWidth={5} />
          <ellipse cx={TT.pit.x} cy={ttScreenY(TT.pit.y)} rx={TT.pit.rx + 10} ry={(TT.pit.ry + 10) * k} fill="none" stroke={INK} strokeWidth={13} strokeDasharray="24 24" />
          <ellipse cx={TT.pit.x} cy={ttScreenY(TT.pit.y)} rx={TT.pit.rx} ry={TT.pit.ry * k} fill="#14110f" stroke={INK} strokeWidth={5} />
          <path d={`M${TT.pit.x - TT.pit.rx + 14} ${ttScreenY(TT.pit.y) - 14}q${TT.pit.rx - 14}-60 ${TT.pit.rx * 2 - 28} 0`} fill="none" stroke="#3a332d" strokeWidth={8} />
        </g>
      )}
      {arena === "wheel" && (
        <g data-wheel transform={`translate(${TT.wheel.x} ${ttScreenY(TT.wheel.y)}) scale(1 ${k})`}>
          <circle r={TT.wheel.r} fill="#8c4a3a" stroke={INK} strokeWidth={8} />
          {[0, 60, 120, 180, 240, 300].map((a) => (
            <path key={a} d={`M0 0L${TT.wheel.r - 5} 0A${TT.wheel.r - 5} ${TT.wheel.r - 5} 0 0 1 ${(TT.wheel.r - 5) * 0.866} ${(TT.wheel.r - 5) * 0.5}z`} transform={`rotate(${a})`} fill="#d9b26a" />
          ))}
          <circle r={34} fill="#5b534e" stroke={INK} strokeWidth={7} />
        </g>
      )}
      {/* Огорожа */}
      <rect y={top - 14} width={w} height={22} fill={arena === "nails" ? "#8d6a45" : "#d99a1c"} stroke={INK} strokeWidth={5} />
      {[-22, w].map((x) => (
        <rect key={x} x={x} y={top - 14} width={22} height={h} fill={arena === "nails" ? "#8d6a45" : "#d99a1c"} stroke={INK} strokeWidth={5} />
      ))}
      {arena !== "nails" && [-22, w].flatMap((x) => Array.from({ length: 13 }, (_, i) => <path key={`${x}${i}`} d={`M${x + 3} ${top + 32 + i * 34}l16-14v13l-16 14z`} fill={INK} />))}
      {arena !== "nails" && Array.from({ length: 31 }, (_, i) => <path key={i} d={`M${i * 40 + 4} ${top + 6}l17-18h16l-17 18z`} fill={INK} />)}
      {arena === "nails" && (
        <g fill="#c9cdd0" stroke={INK} strokeWidth={3}>
          {Array.from({ length: 34 }, (_, i) => (
            <path key={i} d={`M${14 + i * 35.5} ${top + 8}h11l-5.5 22z`} />
          ))}
          {Array.from({ length: 9 }, (_, i) => (
            <path key={`s${i}`} d={`M0 ${top + 46 + i * 42}v11l22-5.5zM${w} ${top + 46 + i * 42}v11l-22-5.5z`} />
          ))}
        </g>
      )}
    </g>
  );
}
