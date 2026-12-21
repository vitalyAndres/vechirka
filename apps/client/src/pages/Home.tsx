import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { NAME_MAX_LENGTH, ROOM_CODE_LENGTH } from "@vechirka/shared";
import { motion } from "framer-motion";
import { Logo } from "../components/Logo";
import { Avatar } from "../components/Avatar";
import { Backdrop } from "../components/Backdrop";
import { client, joinErrorText } from "../lib/colyseus";
import { getPlayerId, lastName, playerSession } from "../lib/storage";
import { setPendingRoom } from "../lib/session";
import { useStrict } from "../lib/theme";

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

  const canSubmit = code.length === ROOM_CODE_LENGTH && name.trim().length > 0 && !busy;

  async function join(e: FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    try {
      const room = await client.joinById(code, { role: "player", name: name.trim(), playerId: getPlayerId() });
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

  return (
    <main className="mx-auto flex min-h-full max-w-md flex-col gap-6 px-5 pt-[max(2rem,env(safe-area-inset-top))] pb-8">
      <Backdrop />
      <div className="relative flex justify-center pt-2">
        <Logo size="md" />
        <div className="deco absolute -top-1 -left-1 -rotate-12">
          <Avatar avatar={0} size={34} bob />
        </div>
        <div className="deco absolute top-10 -right-1 rotate-12">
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
        <label className="flex flex-col gap-2">
          <span className="font-display text-sm font-black tracking-wider text-sun uppercase">Код кімнати</span>
          <input
            className="input font-display text-center text-4xl tracking-[0.5em]"
            inputMode="numeric"
            autoComplete="off"
            placeholder="····"
            value={code}
            maxLength={ROOM_CODE_LENGTH}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, ROOM_CODE_LENGTH))}
          />
        </label>
        <label className="flex flex-col gap-2">
          <span className="font-display text-sm font-black tracking-wider text-sun uppercase">Твоє ім'я</span>
          <input
            className="input"
            autoComplete="nickname"
            placeholder="Наприклад, Оля"
            value={name}
            maxLength={NAME_MAX_LENGTH}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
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
        <button className="btn-primary font-display w-full text-xl" disabled={!canSubmit}>
          {busy ? "Заходимо…" : <>Погнали! <span className="deco">🎉</span></>}
        </button>
      </form>

      <div className="mt-auto flex flex-col items-center gap-2 text-center">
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
