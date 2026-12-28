import { useEffect, useRef } from "react";
import type { TsytPhase } from "@vechirka/shared";
import { ownLevel } from "../../lib/synth";
import { micAllowed } from "../reverse/mic";

/** Без автопідсилення й шумодава: тут важлива справжня гучність, і сміх не можна прийняти за заваду */
const WANT: MediaStreamConstraints = { audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false, channelCount: 1 } };
/** Як часто слухаємо й надсилаємо, мс */
const TICK = 50;
const SEND = 100;
/** Значення, нижче за яке лежить частка k списку */
const at = (list: number[], k: number) => [...list].sort((a, b) => a - b)[Math.floor((list.length - 1) * k)];
/** Щонайменша й найбільша відстань від тиші до «СИР!», дБ */
const MIN_SPAN = 18;
const MAX_SPAN = 42;

/** Налаштування цієї кімнати: вухо, відкрите знову, не вчиться з нуля */
let memo: { floor: number; base: number; min: number; span: number; echo: number | null } | null = null;

/**
 * Вухо велетня. Гучність рахує в дБ: 0 — тиша саме цієї кімнати, 1 — як усі разом гукнули «СИР!».
 * Звук нікуди не пишеться й не надсилається: із телефона чи екрана йде лише число.
 */
export class Ear {
  private ctx: AudioContext;
  private eye: AnalyserNode | null = null;
  private data = new Float32Array(2048);
  private id: ReturnType<typeof setInterval> | null = null;
  private floor = -58;
  private span = 28;
  /** На скільки тихіше мікрофон чує сам телевізор, ніж той грає; null — ще не міряли */
  private echo: number | null = null;
  private quiet: number[] = [];
  private loud: number[] = [];
  private own: { at: number; db: number }[] = [];
  private stage: "idle" | "echo" | "hush" | "shout" = "idle";
  private micTop = -100;
  private ownTop = -100;
  /** 0 — тиша, 1 — «СИР!» */
  value = 0;

  private constructor(private stream: MediaStream) {
    this.ctx = new AudioContext();
    if (memo) {
      Object.assign(this, memo);
      this.tunedOnce = true;
    }
  }

  static async open(): Promise<Ear> {
    if (!micAllowed()) throw new Error("мікрофон недоступний");
    const e = new Ear(await navigator.mediaDevices.getUserMedia(WANT));
    try {
      if (e.ctx.state !== "running") await Promise.race([e.ctx.resume(), new Promise((r) => setTimeout(r, 800))]);
      const src = e.ctx.createMediaStreamSource(e.stream);
      // Гул холодильника й хропіння з колонок лежать нижче за людські голоси
      const high = e.ctx.createBiquadFilter();
      high.type = "highpass";
      high.frequency.value = 220;
      e.eye = e.ctx.createAnalyser();
      e.eye.fftSize = 2048;
      src.connect(high).connect(e.eye);
      e.id = setInterval(() => e.tick(), TICK);
    } catch (err) {
      e.close();
      throw err;
    }
    return e;
  }

  get alive() {
    return this.stream.getAudioTracks().some((t) => t.readyState === "live") && this.ctx.state !== "closed";
  }

  private tick() {
    if (this.ctx.state !== "running") {
      // Браузер ще не пустив звук: нулі — це не тиша кімнати
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return;
    }
    this.eye!.getFloatTimeDomainData(this.data);
    let m = 0;
    for (const v of this.data) m += v * v;
    const db = Math.max(-100, 10 * Math.log10(m / this.data.length + 1e-10));
    const now = performance.now();
    this.own.push({ at: now, db: ownLevel() });
    while (this.own.length && now - this.own[0].at > 450) this.own.shift();
    const own = Math.max(...this.own.map((o) => o.db));
    if (this.stage === "echo") {
      this.micTop = Math.max(this.micTop, db);
      this.ownTop = Math.max(this.ownTop, own);
    }
    // Те, що щойно грав сам телевізор, не рахуємо
    const mine = own > -70 && db < own + (this.echo ?? -14) + 5;
    if (this.stage === "hush") this.quiet.push(db);
    if (this.stage === "shout" && !mine) this.loud.push(db);
    const v = mine ? 0 : (db - this.floor) / this.span;
    this.value = v > this.value ? v : this.value * 0.7 + Math.max(0, v) * 0.3;
    // Кімната поволі змінюється (чайник, вентилятор), та довго гомоніти все одно не вийде
    if (this.stage === "idle" && !mine) {
      this.floor = db < this.floor ? Math.max(this.min, this.floor * 0.98 + db * 0.02) : Math.min(this.base + 7, this.floor + 0.012);
      // Вухо відкрили посеред гри: своєї тиші ще не чуло, тож беремо найтихіше з перших двох секунд
      if (!this.tunedOnce && this.quiet.push(db) === 2000 / TICK) {
        this.base = this.floor = Math.max(-72, at(this.quiet, 0.2));
        this.tunedOnce = true;
      }
    }
  }
  private base = -58;
  /** Нижче тиша не опускається: деякі мікрофони в тиші дають чистий нуль, і тоді шепіт здався б криком */
  private min = -90;
  private tunedOnce = false;

  /** Етапи підлаштування: спершу дзвін з ТВ (скільки з нього ловить мікрофон), тоді тиша, тоді «СИР!» */
  listen(stage: "echo" | "hush" | "shout") {
    this.finish();
    this.stage = stage;
    this.quiet = [];
    this.loud = [];
    this.micTop = this.ownTop = -100;
  }

  /** Підсумок етапу */
  finish() {
    if (this.stage === "echo" && this.ownTop > -60) this.echo = Math.max(-60, Math.min(0, this.micTop - this.ownTop));
    if (this.stage === "hush" && this.quiet.length > 8) {
      this.base = this.floor = Math.max((this.min = -90), at(this.quiet, 0.4));
      this.tunedOnce = true;
    }
    if (this.stage === "shout" && this.loud.length > 8) {
      const top = at(this.loud, 0.9);
      this.min = top - MAX_SPAN;
      this.base = this.floor = Math.max(this.floor, this.min);
      this.span = Math.max(MIN_SPAN, top - this.floor);
    }
    if (this.stage !== "idle") memo = { floor: this.floor, base: this.base, min: this.min, span: this.span, echo: this.echo };
    this.stage = "idle";
  }

  tuned() {
    return { floor: this.floor, span: this.span, echo: this.echo, value: this.value };
  }

  close() {
    if (this.id) clearInterval(this.id);
    this.stream.getTracks().forEach((t) => t.stop());
    void this.ctx.close().catch(() => {});
  }
}

const LISTEN: TsytPhase[] = ["intro", "ears", "hush", "shout", "prep", "night", "morning"];

/**
 * Вухо на весь час гри. on — чи відкривати мікрофон тут; chime — екран: дзенькнути, щоб почути себе самого.
 * report — чи вдалося; send — рівень 10 разів на секунду (лише коли він потрібен).
 */
export function useEar(opts: { on: boolean; phase: TsytPhase | null; report: (ok: boolean) => void; send: (v: number) => void; chime?: () => void; /** Спробувати ще раз: нове число — нова спроба */ attempt?: number }) {
  const ear = useRef<Ear | null>(null);
  const last = useRef(opts);
  last.current = opts;
  const on = opts.on && !!opts.phase && LISTEN.includes(opts.phase);

  useEffect(() => {
    if (!on) return;
    let gone = false;
    Ear.open().then(
      (e) => {
        if (gone) return e.close();
        ear.current = e;
        (window as unknown as { __ear?: () => unknown }).__ear = () => e.tuned();
        last.current.report(true);
      },
      () => !gone && last.current.report(false),
    );
    const id = setInterval(() => {
      const e = ear.current;
      const { phase, send, report } = last.current;
      if (!e) return;
      if (!e.alive) {
        // Мікрофон висмикнули чи забрали
        e.close();
        ear.current = null;
        report(false);
        return;
      }
      if (phase === "night" || phase === "hush" || phase === "shout" || phase === "ears") send(Math.round(e.value * 100) / 100);
    }, SEND);
    return () => {
      gone = true;
      clearInterval(id);
      ear.current?.close();
      ear.current = null;
    };
  }, [on, opts.attempt]);

  const phase = opts.phase;
  useEffect(() => {
    if (phase === "hush") {
      const step = () => ear.current?.listen("echo");
      step();
      last.current.chime?.();
      // Перша секунда — дзвін і останні «та тихо ви!», далі міряємо саму тишу
      const id = setTimeout(() => ear.current?.listen("hush"), 1700);
      return () => clearTimeout(id);
    }
    if (phase === "shout") ear.current?.listen("shout");
    else ear.current?.finish();
  }, [phase]);
  return ear;
}
