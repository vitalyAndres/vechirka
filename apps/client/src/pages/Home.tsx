import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { AVATARS, gamesFor, NAME_MAX_LENGTH, ROOM_CODE_LENGTH } from "@vechirka/shared";
import { AnimatePresence, motion, useAnimationControls } from "framer-motion";
import { Logo } from "../components/Logo";
import { Avatar } from "../components/Avatar";
import { Backdrop } from "../components/Backdrop";
import { client, joinErrorText } from "../lib/colyseus";
import { getPlayerId, lastName, playerSession } from "../lib/storage";
import { setPendingRoom } from "../lib/session";
import { useStrict } from "../lib/theme";
import { Poster } from "../components/covers/Cover";
import { CodeInput } from "../components/CodeInput";

/** Ігри 18+ на вхідній сторінці не показуємо: режим кімнати тут ще невідомий */
const GAMES = gamesFor(false);

export default function Home() {
  const strict = useStrict();
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const saved = playerSession.get();

  const [code, setCode] = useState(params.get("code")?.replace(/\D/g, "").slice(0, ROOM_CODE_LENGTH) ?? "");
  const [name, setName] = useState(lastName.get());
  const [error, setError] = useState<string | null>((location.state as { error?: string } | null)?.error ?? null);
  const [busy, setBusy] = useState(false);
  const [avatar, setAvatar] = useState(lastAvatar);
  const codeRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const hop = useAnimationControls();

  const canSubmit = code.length === ROOM_CODE_LENGTH && name.trim().length > 0 && !busy;

  async function join(e: FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    try {
      const room = await client.joinById(code, { role: "player", name: name.trim(), playerId: getPlayerId(), avatar });
      localStorage.setItem(AVATAR_KEY, String(avatar));
      lastName.set(name.trim());
      playerSession.set({ code, name: name.trim() });
      setPendingRoom(room);
      navigate("/play");
    } catch (err) {
      setError(joinErrorText(err));
    } finally {
      setBusy(false);
    }
  }

  // Перше, що треба ввести: код (якщо його не було в посиланні з QR), потім ім'я
  useEffect(() => {
    if (code.length < ROOM_CODE_LENGTH) codeRef.current?.focus();
    else if (!name.trim()) nameRef.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main className="mx-auto flex min-h-full max-w-md flex-col gap-6 px-5 pt-[max(2rem,env(safe-area-inset-top))] pb-8 lg:mr-[min(52vw,calc(100vw-34rem))] lg:justify-center lg:gap-7">
      <Backdrop />
      <PosterWall />
      <div className="relative flex justify-center pt-2">
        <Logo size="md" />
        <div className="deco absolute -top-1 -left-1 -rotate-12 lg:hidden">
          <Avatar avatar={0} size={34} bob />
        </div>
        <div className="deco absolute top-10 -right-1 rotate-12 lg:hidden">
          <Avatar avatar={3} size={30} bob seed={5} />
        </div>
      </div>
      <motion.p
        initial={{ rotate: -6, scale: 0.8, opacity: 0 }}
        animate={{ rotate: strict ? 0 : -2, scale: 1, opacity: 1 }}
        className="sticker-sm mx-auto bg-mint px-4 py-1.5 text-center font-black text-ink"
      >
        Ігри для компанії <span className="deco">🎮</span>
      </motion.p>

      {saved && saved.code !== code && (
        <button className="btn-secondary w-full" onClick={() => navigate("/play")}>
          ↩︎ Повернутися в кімнату {saved.code}
        </button>
      )}

      <form onSubmit={join} className="card tilt-sm flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between">
            <span className="font-display text-sm font-black tracking-wider text-sun uppercase">Код кімнати</span>
            <span className="text-xs text-cream/50">з великого екрана</span>
          </div>
          <CodeInput
            ref={codeRef}
            value={code}
            length={ROOM_CODE_LENGTH}
            onChange={(v) => {
              setCode(v);
              setError(null);
            }}
            onComplete={() => {
              // Код повний — одразу до імені; якщо ім'я вже є, ховаємо клавіатуру, щоб видно було кнопку
              if (!name.trim()) nameRef.current?.focus();
              else codeRef.current?.blur();
            }}
          />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="join-name" className="font-display text-sm font-black tracking-wider text-sun uppercase">
            Хто ти сьогодні?
          </label>
          <div className="flex items-center gap-3">
            <motion.div animate={hop}>
              <AvatarPick value={avatar} onChange={setAvatar} />
            </motion.div>
            <input
              id="join-name"
              ref={nameRef}
              className="input min-w-0 flex-1"
              autoComplete="nickname"
              enterKeyHint="go"
              placeholder="Наприклад, Оля"
              value={name}
              maxLength={NAME_MAX_LENGTH}
              onChange={(e) => {
                setName(e.target.value);
                // Аватарка «підстрибує» на кожну літеру — живе прев'ю гравця
                void hop.start({ y: [0, -7, 0], transition: { duration: 0.28, ease: "easeOut" } });
              }}
            />
          </div>
          <span className="text-xs text-cream/50">Торкнись аватарки, щоб змінити. Так тебе побачать на екрані.</span>
        </div>
        {error && (
          <motion.div
            key={error}
            initial={{ x: -10 }}
            animate={{ x: [10, -8, 6, 0] }}
            className="sticker-sm bg-buoy px-4 py-3 font-bold text-white"
          >
            😬 {error}
          </motion.div>
        )}
        <motion.button
          className="btn-primary font-display w-full text-xl"
          disabled={!canSubmit}
          animate={canSubmit && !strict ? { scale: [1, 1.04, 1] } : { scale: 1 }}
          transition={canSubmit && !strict ? { duration: 0.5, ease: "easeOut" } : undefined}
        >
          {busy ? "Заходимо…" : <>Погнали! <span className="deco">🎉</span></>}
        </motion.button>
      </form>

      {/* На телефоні — рядок обкладинок під формою */}
      <div aria-hidden className="no-scrollbar -mx-5 flex gap-2.5 overflow-hidden px-5 py-1 lg:hidden">
        {GAMES.filter((g) => g.fresh)
          .concat(GAMES.filter((g) => !g.fresh))
          .slice(0, 8)
          .map((g, i) => (
            <span key={g.id} className={`sticker-sm h-20 w-[3.75rem] shrink-0 overflow-hidden ${i % 2 ? "rotate-2" : "-rotate-2"}`}>
              <Poster game={g} title={false} />
            </span>
          ))}
      </div>

      <div className="mt-auto flex flex-col items-center gap-2 text-center lg:mt-0">
        <span className="text-sm text-cream/50">Ви ведучий? Відкрийте на ТВ або ноутбуці:</span>
        <Link to="/host" className="btn-ghost underline decoration-dotted underline-offset-4">
          📺 Створити кімнату
        </Link>
        <Link to="/admin" className="text-xs text-cream/30 hover:text-cream/60">
          ⚙️ Адмінка
        </Link>
      </div>
    </main>
  );
}

/** Стіна афіш праворуч від форми — лише на широкому екрані */
function PosterWall() {
  const wide = useMediaQuery("(min-width: 1024px)");
  if (!wide) return null;
  const cols = [0, 1, 2, 3].map((k) => GAMES.filter((_, i) => i % 4 === k));
  return (
    <div aria-hidden className="pointer-events-none fixed inset-y-0 right-0 -z-10 w-[56vw] overflow-hidden" style={{ maskImage: "linear-gradient(90deg, transparent, #000 22%)" }}>
      <div className="wall absolute top-1/2 left-[4%] flex h-[150vh] w-[64vw] gap-5">
        {cols.map((games, k) => (
          <div key={k} className="min-w-0 flex-1 overflow-visible">
            <div className="wall-col flex flex-col gap-5" style={{ animationDirection: k % 2 ? "reverse" : "normal", animationDuration: `${64 + k * 9}s` }}>
              {[...games, ...games].map((g, i) => (
                <span key={i} className="sticker block aspect-[3/4] w-full shrink-0 overflow-hidden">
                  <Poster game={g} />
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function useMediaQuery(query: string) {
  const [match, setMatch] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const m = matchMedia(query);
    const on = () => setMatch(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, [query]);
  return match;
}

const AVATAR_KEY = "vk.avatar";

/** Аватарка з минулого разу або випадкова (сервер дасть іншу, якщо цю вже хтось узяв) */
function lastAvatar() {
  const v = Number(localStorage.getItem(AVATAR_KEY));
  return Number.isInteger(v) && v >= 0 && v < AVATARS.length && localStorage.getItem(AVATAR_KEY) !== null ? v : Math.floor(Math.random() * AVATARS.length);
}

/** Аватарка-кнопка: дотик — наступна, з обертом */
function AvatarPick({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const strict = useStrict();
  return (
    <button
      type="button"
      className="relative grid h-[76px] w-[76px] shrink-0 place-items-center"
      onClick={() => onChange((value + 1) % AVATARS.length)}
      aria-label="Змінити аватарку"
      data-testid="join-avatar"
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div
          key={value}
          initial={{ scale: 0.3, rotate: strict ? 0 : -120, opacity: 0 }}
          animate={{ scale: 1, rotate: 0, opacity: 1 }}
          exit={{ scale: 0.3, rotate: strict ? 0 : 120, opacity: 0, transition: { duration: 0.15 } }}
          transition={{ type: "spring", stiffness: 420, damping: 20 }}
        >
          <Avatar avatar={value} size={70} />
        </motion.div>
      </AnimatePresence>
      <span className="sticker-sm absolute -right-1 -bottom-1 grid h-7 w-7 place-items-center bg-sun text-base leading-none font-black text-ink">↻</span>
    </button>
  );
}
