import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { NAME_MAX_LENGTH, ROOM_CODE_LENGTH } from "@vechirka/shared";
import { Logo } from "../components/Logo";
import { client, joinErrorText } from "../lib/colyseus";
import { getPlayerId, lastName, playerSession } from "../lib/storage";
import { setPendingRoom } from "../lib/session";

export default function Home() {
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
      <div className="flex justify-center pt-2">
        <Logo size="md" />
      </div>
      <p className="text-center text-lg text-cream/70">Ігри для компанії. Ваш телефон — пульт.</p>

      {saved && saved.code !== code && (
        <button className="btn-secondary w-full" onClick={() => navigate("/play")}>
          ↩︎ Повернутися в кімнату {saved.code}
        </button>
      )}

      <form onSubmit={join} className="card flex flex-col gap-4">
        <label className="flex flex-col gap-2">
          <span className="text-sm font-bold tracking-wider text-cream/60 uppercase">Код кімнати</span>
          <input
            className="input text-center text-4xl tracking-[0.5em]"
            inputMode="numeric"
            autoComplete="off"
            placeholder="····"
            value={code}
            maxLength={ROOM_CODE_LENGTH}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, ROOM_CODE_LENGTH))}
          />
        </label>
        <label className="flex flex-col gap-2">
          <span className="text-sm font-bold tracking-wider text-cream/60 uppercase">Твоє ім'я</span>
          <input
            className="input"
            autoComplete="nickname"
            placeholder="Наприклад, Оля"
            value={name}
            maxLength={NAME_MAX_LENGTH}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        {error && <div className="rounded-xl bg-buoy/20 px-4 py-3 font-semibold text-buoy">{error}</div>}
        <button className="btn-primary w-full text-xl" disabled={!canSubmit}>
          {busy ? "Заходимо…" : "Погнали! 🎉"}
        </button>
      </form>

      <div className="mt-auto flex flex-col items-center gap-2 text-center">
        <span className="text-sm text-cream/50">Ви ведучий? Відкрийте на ТВ або ноутбуці:</span>
        <Link to="/host" className="btn-ghost underline decoration-dotted underline-offset-4">
          📺 Створити кімнату
        </Link>
      </div>
    </main>
  );
}
