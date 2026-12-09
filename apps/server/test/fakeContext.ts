import type { GameContext, GamePlayer } from "../src/games/types.ts";

/** Тестовий контекст гри з керованим годинником */
export function fakeContext<Pub extends { phase: string }, Priv>(names: string[], content: { id: string; data: unknown }[] = []) {
  let now = 1_000_000;
  let timers: { at: number; fn: () => void; id: number }[] = [];
  let nextId = 0;
  const frames: unknown[] = [];
  const cancelled = new Set<number>();
  const players: GamePlayer[] = names.map((n, i) => ({ id: `p${i}`, name: n, avatar: i, connected: true }));
  const scores: Record<string, number> = {};
  const priv: Record<string, Priv> = {};
  const state = { pub: null as unknown as Pub };
  let seed = 42;
  const ctx: GameContext<Pub, Priv> = {
    players: () => players,
    setPublic: (v) => (state.pub = structuredClone(v)),
    setPrivate: (id, v) => (priv[id] = structuredClone(v)),
    addScore: (id, pts) => (scores[id] = (scores[id] ?? 0) + pts),
    schedule: (ms, fn) => {
      const id = nextId++;
      timers.push({ at: now + ms, fn, id });
      return () => (timers = timers.filter((t) => t.id !== id));
    },
    every: (ms, fn) => {
      const id = nextId++;
      const tick = () => {
        fn();
        if (timers.some((t) => t.id === id) === false && !cancelled.has(id)) timers.push({ at: now + ms, fn: tick, id });
      };
      timers.push({ at: now + ms, fn: tick, id });
      return () => {
        cancelled.add(id);
        timers = timers.filter((t) => t.id !== id);
      };
    },
    stream: (data) => {
      frames.push(data);
      if (frames.length > 50) frames.shift();
    },
    now: () => now,
    random: () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    usedContent: new Set(),
    content: <T,>() => content as { id: string; data: T }[],
  };
  function advance(ms: number) {
    const target = now + ms;
    for (;;) {
      timers.sort((a, b) => a.at - b.at);
      const t = timers[0];
      if (!t || t.at > target) break;
      timers.shift();
      now = t.at;
      t.fn();
    }
    now = target;
  }
  function until(phase: Pub["phase"]) {
    for (let i = 0; i < 2000 && state.pub.phase !== phase; i++) advance(250);
    if (state.pub.phase !== phase) throw new Error(`фаза ${phase} не настала, зараз ${state.pub.phase}`);
  }
  return {
    ctx,
    players,
    scores,
    priv,
    frames,
    get pub() {
      return state.pub;
    },
    advance,
    until,
  };
}
