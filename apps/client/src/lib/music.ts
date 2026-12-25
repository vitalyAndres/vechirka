import { useEffect, useSyncExternalStore } from "react";
import { MOODS, type Mood } from "./moods";
import { isMuted, listenAccents } from "./sfx";
import { onSpeaking } from "./speech";

/**
 * Фонова музика на ТВ: вільні треки (CC0) з OpenGameArt, див. public/music/CREDITS.md.
 * Кожен трек має настрій (або кілька); гра просить свій, а на ТВ можна обрати інший чи «усе підряд».
 * Грають у випадковому порядку з плавним переходом; коли говорить ведучий чи лунають фанфари — тихішають.
 */

export interface Track {
  file: string;
  title: string;
  author: string;
  moods: Mood[];
}

export const TRACKS: Track[] = [
  { file: "funky-house.mp3", title: "Funky House", author: "Of Far Different Nature", moods: ["party"] },
  { file: "party-sector.mp3", title: "Party Sector", author: "Joth", moods: ["party", "arcade"] },
  { file: "nightclub.mp3", title: "1-UP Nightclub", author: "neonarkade", moods: ["party", "neon"] },
  { file: "joyfully.mp3", title: "Joyfully", author: "MintoDog", moods: ["party"] },
  { file: "funky-disco.mp3", title: "Funky Disco Beats", author: "Fupi", moods: ["party"] },
  { file: "raspberry-jam.mp3", title: "Raspberry Jam", author: "congusbongus", moods: ["party"] },
  { file: "rhythm-garden.mp3", title: "Rhythm Garden", author: "congusbongus", moods: ["party", "neon"] },
  { file: "plomo.mp3", title: "Plomo", author: "LushoGames", moods: ["party"] },
  { file: "wednesday-night.mp3", title: "Wednesday Night", author: "Zane Little Music", moods: ["party", "lounge"] },
  { file: "bossa-nova.mp3", title: "Bossa Nova", author: "Joth", moods: ["lounge"] },
  { file: "which-mustard.mp3", title: "Which Brand of Mustard Shall I Buy", author: "congusbongus", moods: ["lounge"] },
  { file: "coffee-house.mp3", title: "Coffee House Bump", author: "OatCog", moods: ["lounge"] },
  { file: "cozy-puzzle.mp3", title: "Cozy Puzzle", author: "MintoDog", moods: ["lounge"] },
  { file: "catchy-swing.mp3", title: "Catchy Swing", author: "Doge", moods: ["lounge", "circus"] },
  { file: "covert-operations.mp3", title: "Covert Operations", author: "artisticdude", moods: ["intrigue"] },
  { file: "heavy-heist.mp3", title: "Heavy Heist", author: "bertsz", moods: ["intrigue", "arcade"] },
  { file: "backup-plan.mp3", title: "Backup Plan", author: "Zane Little Music", moods: ["intrigue"] },
  { file: "enchanted-tiki.mp3", title: "Enchanted Tiki 86", author: "cynicmusic", moods: ["intrigue", "spooky"] },
  { file: "fever-stadium.mp3", title: "Fever Stadium", author: "MintoDog", moods: ["arcade"] },
  { file: "rhythm-factory.mp3", title: "Rhythm Factory", author: "Zane Little Music", moods: ["arcade"] },
  { file: "disco-bits.mp3", title: "Disco Bits", author: "iamoneabe", moods: ["arcade"] },
  { file: "pushing-ahead.mp3", title: "Pushing Ahead", author: "Centurion_of_war", moods: ["arcade"] },
  { file: "hungry-fridge.mp3", title: "The Fridge Is Hungry", author: "congusbongus", moods: ["circus"] },
  { file: "to-the-circus.mp3", title: "Taking You to the Circus", author: "Pro Sensory", moods: ["circus"] },
  { file: "ragtime.mp3", title: "Ragtime! Jazz", author: "Tarush Singhal", moods: ["circus"] },
  { file: "burger-pope.mp3", title: "The Burger Pope", author: "Spring Spring", moods: ["circus"] },
  { file: "midnight-drive.mp3", title: "Midnight Drive", author: "congusbongus", moods: ["neon"] },
  { file: "slampe.mp3", title: "Slampe", author: "Fupi", moods: ["neon"] },
  { file: "electrofunk.mp3", title: "ElectroFunk Therapy", author: "Funk Police", moods: ["neon"] },
  { file: "sidekick.mp3", title: "Sidekick", author: "Deva", moods: ["neon"] },
  { file: "wonderful-nightmare.mp3", title: "A Wonderful Nightmare", author: "SpiderDave", moods: ["spooky"] },
  { file: "spooky-tune.mp3", title: "Spooky Tune", author: "tamesu", moods: ["spooky"] },
  { file: "halloween.mp3", title: "Halloween", author: "Pro Sensory", moods: ["spooky"] },
  { file: "hiphop-theme.mp3", title: "Instrumental Hip-Hop theme", author: "obscure-music", moods: ["hiphop"] },
  { file: "headspin.mp3", title: "Headspin", author: "congusbongus", moods: ["hiphop"] },
  { file: "potential-rap.mp3", title: "Potential Rap", author: "Pro Sensory", moods: ["hiphop"] },
  { file: "funky-hiphop-jam.mp3", title: "Funky Hip Hop Lofi Jam", author: "omfgdude", moods: ["hiphop"] },
];
const byFile = new Map(TRACKS.map((t) => [t.file, t]));

/** Що обрано на ТВ: музика під гру, усе підряд чи один настрій */
export type MusicChoice = "auto" | "all" | Mood;

const KEY = "vk.music";
/** Перехід між треками, с */
const FADE = 3;
/** Наскільки тихішає музика, поки говорить ведучий */
const DUCK = 0.3;

export interface MusicSettings {
  on: boolean;
  /** 0…1 */
  volume: number;
  choice: MusicChoice;
  /** Файли, які господарі прибрали з ефіру */
  off: string[];
}

let settings: MusicSettings = load();
let current: Track | null = null;
/** Черга поточного набору */
let order: Track[] = [];
/** Що вже грало — для кнопки «назад» і щоб не повторюватись */
const history: Track[] = [];
let ducked = false;
/** Настрій, який просить гра (у лобі — вечірка) */
let wish: Mood = "party";
/** Наскільки тихішає музика, поки говорить ведучий (гра може змінити) */
let duckLevel = DUCK;
/** До якого часу музика поступається фанфарам чи вибуху */
let accentUntil = 0;

/** Який набір грає зараз. Репові потрібен біт, тож хіп-хоп гра отримує завжди */
const setName = (): "all" | Mood => (settings.choice === "auto" || wish === "hiphop" ? wish : settings.choice);

/** Треки набору без прибраних; якщо прибрали всі — грають усі */
export function tracksOf(name: "all" | Mood): Track[] {
  return name === "all" ? TRACKS : TRACKS.filter((t) => t.moods.includes(name));
}
function playable(): Track[] {
  const all = tracksOf(setName());
  const kept = all.filter((t) => !settings.off.includes(t.file));
  return kept.length ? kept : all;
}
/** Скільки сторінок зараз хочуть музику (ТВ) */
let users = 0;
let blocked = false;
const players: HTMLAudioElement[] = [];
let active: HTMLAudioElement | null = null;
let ticker: ReturnType<typeof setInterval> | null = null;
const listeners = new Set<() => void>();
let snapshot = { settings, track: null as Track | null, set: setName(), blocked, canBack: false };

function load(): MusicSettings {
  let raw: Partial<MusicSettings> | null = null;
  try {
    raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<MusicSettings> | null;
  } catch {
    /* зіпсований запис — беремо звичайні налаштування */
  }
  return {
    on: raw?.on ?? true,
    volume: clamp(raw?.volume ?? 0.35),
    choice: raw?.choice === "all" || MOODS.some((m) => m.id === raw?.choice) ? raw!.choice! : "auto",
    off: Array.isArray(raw?.off) ? raw.off : [],
  };
}

function clamp(v: number) {
  return Math.min(1, Math.max(0, Number(v) || 0));
}

function emit() {
  snapshot = { settings, track: current, set: setName(), blocked, canBack: history.length > 1 };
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
  const before = setName();
  settings = { ...settings, ...patch, volume: clamp(patch.volume ?? settings.volume) };
  localStorage.setItem(KEY, JSON.stringify(settings));
  if (patch.off) order = order.filter((t) => !settings.off.includes(t.file));
  if (setName() !== before) retune();
  emit();
  sync();
}

/** Прибрати трек з ефіру чи повернути; якщо саме він грає — далі наступний */
export function toggleTrack(file: string) {
  const off = settings.off.includes(file) ? settings.off.filter((f) => f !== file) : [...settings.off, file];
  setMusicSettings({ off });
  if (off.includes(file) && current?.file === file && playable().some((t) => t.file !== file)) nextTrack();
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
listenAccents((sec) => {
  accentUntil = Math.max(accentUntil, performance.now() + sec * 1000);
});

/** Скільки екранів просять тиші (у грі звучить свій джингл) */
let holds = 0;
const wanted = () => users > 0 && holds === 0 && settings.on && !isMuted();
/** Гучність, до якої тягнемо поточний трек */
const accented = () => performance.now() < accentUntil;
const target = () => (wanted() ? settings.volume * 0.6 * Math.min(ducked ? duckLevel : 1, accented() ? 0.5 : 1) : 0);

function shuffle() {
  order = playable();
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  // Те, що звучало нещодавно, — у кінець черги
  const recent = history.slice(-Math.min(4, order.length - 1));
  order = [...order.filter((t) => !recent.includes(t)), ...recent.filter((t) => order.includes(t) && t !== current)];
  if (!order.length) order = playable();
}

function element() {
  const free = players.find((p) => p !== active) ?? (players.length < 2 ? new Audio() : players[0]);
  if (!players.includes(free)) {
    free.preload = "auto";
    players.push(free);
  }
  return free;
}

/** Увімкнути трек: новий плавно наростає, старий плавно стихає */
export function playTrack(t: Track) {
  current = t;
  if (history.at(-1) !== t) history.push(t);
  if (history.length > 30) history.shift();
  const el = element();
  el.src = `/music/${t.file}`;
  el.volume = 0;
  active = el;
  if (wanted()) play(el);
  emit();
}

export function nextTrack() {
  if (!order.length) shuffle();
  playTrack(order.shift()!);
}

/** Попередній трек, а якщо його нема — цей спочатку */
export function prevTrack() {
  if (history.length > 1) {
    history.pop();
    playTrack(history.at(-1)!);
  } else if (active) active.currentTime = 0;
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
    const next = v < goal ? Math.min(goal, v + step) : Math.max(goal, v - step * ((ducked || accented()) && el === active ? 3 : 1));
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
(window as unknown as { __music?: () => unknown }).__music = () => ({
  playlist: setName(),
  file: current?.file,
  playing: !!active && !active.paused,
  time: active?.currentTime ?? 0,
  volume: active?.volume ?? 0,
  ducked,
  accent: accented(),
});

/** Набір змінився: якщо поточний трек пасує й новому настрою — догравай, інакше плавно міняємо */
function retune() {
  order = [];
  if (!active || (current && playable().includes(current))) return emit();
  if (wanted()) nextTrack();
  else {
    active.pause();
    active = null;
    current = null;
    emit();
  }
}

/** Настрій, який пасує до того, що зараз на екрані */
export function useMusicMood(mood: Mood) {
  useEffect(() => {
    if (wish === mood) return;
    const before = setName();
    wish = mood;
    if (setName() !== before) retune();
  }, [mood]);
}

/** Гра просить свою глибину приглушення під голос; при виході — повертаємо звичну */
export function useMusicDuck(duck: number) {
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

/** Гучність для гри, яка грає музику сама («Енімем»): 0 — музику вимкнено, 1 — звичний рівень */
export function getMusicLevel() {
  return settings.on ? Math.min(1.6, settings.volume / 0.35) : 0;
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
