import { useEffect, useRef } from "react";
import type { RevDevice, RevRec } from "@vechirka/shared";
import { serverUrl } from "../../lib/colyseus";

/** Чи браузер узагалі дає мікрофон цій сторінці (лише https або localhost) */
export const micAllowed = () => window.isSecureContext && !!navigator.mediaDevices?.getUserMedia;

const WANT: MediaStreamConstraints = { audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true, channelCount: 1 } };

/** Спитати дозвіл і одразу відпустити мікрофон */
export async function askMic(): Promise<boolean> {
  if (!micAllowed()) return false;
  try {
    const s = await navigator.mediaDevices.getUserMedia(WANT);
    s.getTracks().forEach((t) => t.stop());
    return true;
  } catch {
    return false;
  }
}

const WORKLET = `registerProcessor("vk-tap", class extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(1024); this.n = 0; }
  process(inputs) {
    const x = inputs[0][0];
    if (x) for (let i = 0; i < x.length; i++) {
      this.b[this.n++] = x[i];
      if (this.n === 1024) { this.port.postMessage(this.b.slice()); this.n = 0; }
    }
    return true;
  }
});`;

/** Скільки звуку перед натисканням теж зберігаємо: поки команда йде мережею, людина вже говорить */
const PRE_MS = 350;
const RATE = 16_000;

/** Мікрофон, що слухає безперервно, а віддає лише шматок між start і stop */
export class Tap {
  level = 0;
  private ctx: AudioContext;
  private chunks: Float32Array[] = [];
  private rec: Float32Array[] | null = null;
  private constructor(private stream: MediaStream) {
    this.ctx = new AudioContext();
  }

  static async open(): Promise<Tap> {
    const tap = new Tap(await navigator.mediaDevices.getUserMedia(WANT));
    try {
      await tap.wire();
    } catch (e) {
      tap.close();
      throw e;
    }
    return tap;
  }

  private async wire() {
    const { ctx } = this;
    if (ctx.state !== "running") await ctx.resume();
    const src = ctx.createMediaStreamSource(this.stream);
    const hush = ctx.createGain();
    hush.gain.value = 0;
    hush.connect(ctx.destination);
    const take = (x: Float32Array) => this.feed(x);
    if (ctx.audioWorklet) {
      const url = URL.createObjectURL(new Blob([WORKLET], { type: "text/javascript" }));
      await ctx.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url));
      const node = new AudioWorkletNode(ctx, "vk-tap");
      node.port.onmessage = (e: MessageEvent<Float32Array>) => take(e.data);
      src.connect(node).connect(hush);
    } else {
      const node = (ctx as AudioContext).createScriptProcessor(1024, 1, 1);
      node.onaudioprocess = (e) => take(e.inputBuffer.getChannelData(0).slice());
      src.connect(node).connect(hush);
    }
  }

  private feed(x: Float32Array) {
    let s = 0;
    for (const v of x) s += v * v;
    const now = Math.min(1, Math.sqrt(s / x.length) * 5);
    this.level = Math.max(now, this.level * 0.82);
    if (this.rec) this.rec.push(x);
    else {
      this.chunks.push(x);
      const keep = Math.ceil((PRE_MS / 1000) * this.ctx.sampleRate / x.length);
      if (this.chunks.length > keep) this.chunks.splice(0, this.chunks.length - keep);
    }
  }

  start() {
    this.rec = [...this.chunks];
    this.chunks = [];
  }

  /** Записане як 16-бітний моно-звук 16 кГц */
  async stop(): Promise<ArrayBuffer | null> {
    const parts = this.rec;
    this.rec = null;
    const n = parts?.reduce((s, p) => s + p.length, 0) ?? 0;
    if (!parts || !n) return null;
    const off = new OfflineAudioContext(1, Math.ceil((n * RATE) / this.ctx.sampleRate), RATE);
    const buf = off.createBuffer(1, n, this.ctx.sampleRate);
    let at = 0;
    for (const p of parts) {
      buf.copyToChannel(p as Float32Array<ArrayBuffer>, 0, at);
      at += p.length;
    }
    const src = off.createBufferSource();
    src.buffer = buf;
    src.connect(off.destination);
    src.start();
    const x = (await off.startRendering()).getChannelData(0);
    const out = new DataView(new ArrayBuffer(x.length * 2));
    for (let i = 0; i < x.length; i++) out.setInt16(i * 2, Math.max(-1, Math.min(1, x[i])) * 32767, true);
    return out.buffer;
  }

  close() {
    this.stream.getTracks().forEach((t) => t.stop());
    void this.ctx.close().catch(() => {});
  }
}

/**
 * Записувач за командами сервера: відкриває мікрофон на час черги, пише, доки rec.state = "on",
 * і надсилає файл. Однаковий для екрана й телефона.
 */
export function useRecorder(rec: (Pick<RevRec, "key" | "by" | "state"> & { device: string }) | null, device: RevDevice, mine: boolean, onBroken: () => void) {
  const tap = useRef<Tap | null>(null);
  const opening = useRef<Promise<Tap | null> | null>(null);
  const broken = useRef(onBroken);
  broken.current = onBroken;
  const active = !!rec && mine && rec.device === device;
  // Черга одна й та сама, навіть коли ключ змінився після переписування
  const turn = active ? rec.by : "";
  useEffect(() => {
    if (!turn) return;
    let gone = false;
    opening.current = Tap.open().then(
      (t) => {
        if (gone) {
          t.close();
          return null;
        }
        return (tap.current = t);
      },
      () => {
        if (!gone) broken.current();
        return null;
      },
    );
    return () => {
      gone = true;
      tap.current?.close();
      tap.current = null;
      opening.current = null;
    };
  }, [turn]);

  const state = active ? rec.state : null;
  const key = active ? rec.key : "";
  const running = useRef(false);
  useEffect(() => {
    if (state === "on") {
      running.current = true;
      void opening.current?.then((t) => running.current && t?.start());
    } else if (state === "busy" && running.current) {
      running.current = false;
      void opening.current
        ?.then((t) => t?.stop())
        .then((body) =>
          fetch(`${serverUrl()}/reverse/take/${key}`, { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: body ?? new ArrayBuffer(0) }),
        )
        .catch(() => {});
    } else running.current = false;
  }, [state, key]);
  return tap;
}

/** Екран каже серверу, чи є в нього мікрофон */
export const reportMic = (studio: string, ok: boolean) => fetch(`${serverUrl()}/reverse/mic/${studio}?ok=${ok ? 1 : 0}`, { method: "POST" }).catch(() => {});
