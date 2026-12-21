import { useEffect, useSyncExternalStore } from "react";
import { isMuted } from "./sfx";
import { onSpeaking } from "./speech";

/**
 * Фонова музика на ТВ: вільні треки (CC0) з OpenGameArt, див. public/music/CREDITS.md.
 * Грають по колу у випадковому порядку з плавним переходом; коли говорить ведучий — тихішають.
 */

export interface Track {
  file: string;
  title: string;
  author: string;
}

/** Набори треків: звичайна вечірка і хіп-хоп біти для «Енімема» */
export const PLAYLISTS = {
  party: [
    { file: "funky-house.mp3", title: "Funky House", author: "Of Far Different Nature" },
    { file: "party-sector.mp3", title: "Party Sector", author: "Joth" },
    { file: "nightclub.mp3", title: "1-UP Nightclub", author: "neonarkade" },
    { file: "joyfully.mp3", title: "Joyfully", author: "MintoDog" },
    { file: "funky-disco.mp3", title: "Funky Disco Beats", author: "Fupi" },
  ],
  hiphop: [
    { file: "hiphop-theme.mp3", title: "Instrumental Hip-Hop theme", author: "obscure-music" },
    { file: "headspin.mp3", title: "Headspin", author: "congusbongus" },
    { file: "potential-rap.mp3", title: "Potential Rap", author: "pro-sensory" },
    { file: "funky-hiphop-jam.mp3", title: "Funky Hip Hop Lofi Jam", author: "omfgdude" },
  ],
} satisfies Record<string, Track[]>;
export type PlaylistName = keyof typeof PLAYLISTS;

const KEY = "vk.music";
/** Перехід між треками, с */
const FADE = 3;
/** Наскільки тихішає музика, поки говорить ведучий */
const DUCK = 0.3;

export interface MusicSettings {
  on: boolean;
  /** 0…1 */
  volume: number;
}

let settings: MusicSettings = load();
let track = -1;
let order: number[] = [];
let ducked = false;
let playlist: PlaylistName = "party";
/** Наскільки тихішає музика, поки говорить ведучий (гра може змінити) */
let duckLevel = DUCK;
const tracks = (): Track[] => PLAYLISTS[playlist];
/** Скільки сторінок зараз хочуть музику (ТВ) */
let users = 0;
let blocked = false;
const players: HTMLAudioElement[] = [];
let active: HTMLAudioElement | null = null;
let ticker: ReturnType<typeof setInterval> | null = null;
const listeners = new Set<() => void>();
let snapshot = { settings, track: null as Track | null, blocked };

function load(): MusicSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<MusicSettings> | null;
    return { on: raw?.on ?? true, volume: clamp(raw?.volume ?? 0.35) };
  } catch {
    return { on: true, volume: 0.35 };
  }
}

const clamp = (v: number) => Math.min(1, Math.max(0, Number(v) || 0));

function emit() {
  snapshot = { settings, track: tracks()[track] ?? null, blocked };
  for (const l of listeners) l();
}

export function useMusicState() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => snapshot,
  );
}

export function setMusicSettings(patch: Partial<MusicSettings>) {
  settings = { ...settings, ...patch, volume: clamp(patch.volume ?? settings.volume) };
  localStorage.setItem(KEY, JSON.stringify(settings));
  emit();
  sync();
}

/** Програвачі музики (для аналізатора світла в такт) */
export function musicElements(): readonly HTMLAudioElement[] {
  return players;
}

/** Ведучий почав/закінчив говорити */
export function duckMusic(on: boolean) {
  ducked = on;
}
onSpeaking(duckMusic);

/** Скільки екранів просять тиші (у грі звучить свій джингл) */
let holds = 0;
const wanted = () => users > 0 && holds === 0 && settings.on && !isMuted();
/** Гучність, до якої тягнемо поточний трек */
const target = () => (wanted() ? settings.volume * 0.6 * (ducked ? duckLevel : 1) : 0);

function shuffle() {
  order = tracks().map((_, i) => i).filter((i) => i !== track);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
}

function element() {
  const free = players.find((p) => p !== active) ?? (players.length < 2 ? new Audio() : players[0]);
  if (!players.includes(free)) {
    free.preload = "auto";
    players.push(free);
  }
  return free;
}

/** Наступний трек: новий плавно наростає, старий плавно стихає */
export function nextTrack() {
  if (!order.length) shuffle();
  track = order.shift()!;
  const el = element();
  el.src = `/music/${tracks()[track].file}`;
  el.volume = 0;
  active = el;
  play(el);
  emit();
}

function play(el: HTMLAudioElement) {
  el.play().then(
    () => {
      if (blocked) {
        blocked = false;
        emit();
      }
    },
    () => {
      // Автовідтворення заборонено до першого кліку — чекаємо його
      if (!blocked) {
        blocked = true;
        emit();
      }
      const retry = () => wanted() && active === el && play(el);
      document.addEventListener("pointerdown", retry, { once: true });
      document.addEventListener("keydown", retry, { once: true });
    },
  );
}

/** Крок плавної гучності: 20 разів на секунду */
function tick() {
  const step = 0.05 / FADE;
  for (const el of players) {
    const goal = el === active ? target() : 0;
    const v = el.volume;
    const next = v < goal ? Math.min(goal, v + step) : Math.max(goal, v - step * (ducked && el === active ? 3 : 1));
    if (next !== v) el.volume = next;
    if (el !== active && next === 0 && !el.paused) el.pause();
  }
  if (active && !wanted() && active.volume === 0 && !active.paused) active.pause();
  // Скоро кінець — починаємо наступний
  if (active && wanted() && Number.isFinite(active.duration) && active.duration - active.currentTime < FADE) nextTrack();
}

function sync() {
  if (wanted()) {
    if (!active) nextTrack();
    else if (active.paused) play(active);
    ticker ??= setInterval(tick, 50);
  }
}

// Для перевірок у браузері
(window as unknown as { __music?: () => unknown }).__music = () => ({ playlist, track, file: tracks()[track]?.file, playing: !!active && !active.paused, time: active?.currentTime ?? 0, volume: active?.volume ?? 0, ducked });

function switchPlaylist(name: PlaylistName) {
  if (playlist === name) return;
  playlist = name;
  order = [];
  track = -1;
  if (active && wanted()) nextTrack();
  else {
    active?.pause();
    active = null;
    emit();
  }
}

/** Гра просить свій набір треків і свою глибину приглушення; при виході — повертаємо звичайні */
export function useMusicPlaylist(name: PlaylistName, duck = DUCK) {
  useEffect(() => {
    switchPlaylist(name);
    return () => switchPlaylist("party");
  }, [name]);
  useEffect(() => {
    duckLevel = duck;
    return () => {
      duckLevel = DUCK;
    };
  }, [duck]);
}

/** ТВ: музика грає, поки сторінка відкрита */
export function useBackgroundMusic() {
  useEffect(() => {
    users++;
    sync();
    // Вимкнули/увімкнули загальний звук — підхоплюємо
    const poll = setInterval(sync, 1000);
    return () => {
      users--;
      clearInterval(poll);
    };
  }, []);
}

/** Гра просить тиші: фонова музика плавно стихає, поки on (наприклад, звучить рекламний джингл) */
export function useMusicHold(on: boolean) {
  useEffect(() => {
    if (!on) return;
    holds++;
    return () => {
      holds--;
      sync();
    };
  }, [on]);
}
