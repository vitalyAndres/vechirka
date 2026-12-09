import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import type { PackView } from "@vechirka/shared";
import { Logo } from "../components/Logo";
import { Toast } from "../components/Banner";
import { adminApi, ApiError, type AdminMeta } from "../admin/api";
import { ErrorBox, Modal, Toggle } from "../admin/Modal";
import { PackPanel } from "../admin/PackPanel";

export default function Admin() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  useEffect(() => {
    document.title = "Адмінка · Рятівник вечірки";
    adminApi
      .me()
      .then((r) => setAuthed(r.authed))
      .catch(() => setAuthed(false));
  }, []);
  if (authed === null) return <div className="grid min-h-dvh place-items-center text-cream/50">Завантаження…</div>;
  return authed ? <Dashboard onLogout={() => setAuthed(false)} /> : <Login onLogin={() => setAuthed(true)} />;
}

function Login({ onLogin }: { onLogin: () => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center gap-8 p-6">
      <Logo size="md" />
      <form
        className="card flex w-full flex-col gap-4 p-6"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          try {
            await adminApi.login(password);
            onLogin();
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <h1 className="font-display text-2xl font-black">🔐 Адмінка</h1>
        <input
          type="password"
          className="field"
          placeholder="Пароль"
          autoFocus
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <ErrorBox error={error} />
        <button className="btn-primary" disabled={!password || busy}>
          {busy ? "Перевіряю…" : "Увійти"}
        </button>
        <p className="text-xs text-cream/50">
          Пароль задається змінною ADMIN_PASSWORD. Якщо її немає — сервер згенерував пароль і показав його в консолі під час запуску (а також зберіг у
          data/admin-password.txt).
        </p>
      </form>
      <Link to="/" className="btn-ghost text-sm">
        ← На головну
      </Link>
    </main>
  );
}

function Dashboard({ onLogout }: { onLogout: () => void }) {
  const [meta, setMeta] = useState<AdminMeta | null>(null);
  const [game, setGame] = useState<string | null>(null);
  const [packs, setPacks] = useState<PackView[]>([]);
  const [packId, setPackId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fail = useCallback(
    (e: unknown) => {
      if (e instanceof ApiError && e.status === 401) onLogout();
      else setError((e as Error).message);
    },
    [onLogout],
  );

  useEffect(() => {
    adminApi
      .meta()
      .then((m) => {
        setMeta(m);
        setGame(m.games[0]?.id ?? null);
      })
      .catch(fail);
  }, [fail]);

  const loadPacks = useCallback(
    async (g: string, select?: string) => {
      try {
        const list = await adminApi.packs(g);
        setPacks(list);
        setPackId((cur) => select ?? (list.some((p) => p.id === cur) ? cur : (list[0]?.id ?? null)));
      } catch (e) {
        fail(e);
      }
    },
    [fail],
  );

  useEffect(() => {
    if (game) loadPacks(game);
  }, [game, loadPacks]);

  const notify = (text: string) => {
    setToast(text);
    setTimeout(() => setToast((t) => (t === text ? null : t)), 2500);
  };

  const pack = packs.find((p) => p.id === packId) ?? null;

  return (
    <div className="mx-auto flex min-h-dvh max-w-7xl flex-col gap-6 p-6">
      <header className="flex flex-wrap items-center gap-4">
        <Link to="/">
          <Logo size="sm" />
        </Link>
        <span className="font-display text-xl font-black text-cream/60">/ адмінка</span>
        <div className="ml-auto flex items-center gap-3">
          {meta && !meta.ai.configured && (
            <span className="text-xs text-cream/40" title="Задайте ANTHROPIC_API_KEY на сервері">
              ШІ не налаштовано
            </span>
          )}
          <button
            className="btn-sm bg-night-3"
            onClick={async () => {
              await adminApi.logout().catch(() => {});
              onLogout();
            }}
          >
            Вийти
          </button>
        </div>
      </header>

      <nav className="flex flex-wrap gap-3">
        {meta?.games.map((g) => (
          <button
            key={g.id}
            onClick={() => setGame(g.id)}
            className={`sticker-sm px-4 py-2 font-display text-lg font-black transition ${game === g.id ? "bg-sun text-ink" : "bg-night-2 hover:bg-night-3"}`}
          >
            {g.emoji} {g.title}
          </button>
        ))}
      </nav>

      <ErrorBox error={error} />

      <div className="grid flex-1 items-start gap-6 md:grid-cols-[260px_1fr]">
        <aside className="flex flex-col gap-2 md:sticky md:top-6">
          <div className="mb-1 flex items-center justify-between px-1">
            <h2 className="text-sm font-black tracking-wide text-cream/50 uppercase">Набори</h2>
            <button className="btn-sm bg-sun py-1 text-ink" onClick={() => setCreating(true)} disabled={!game}>
              ＋ Новий
            </button>
          </div>
          <AnimatePresence initial={false}>
            {packs.map((p) => (
              <motion.button
                key={p.id}
                layout
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                onClick={() => setPackId(p.id)}
                className={`flex flex-col items-start gap-1 rounded-2xl border-2 px-3 py-2.5 text-left transition ${
                  p.id === packId ? "border-ink bg-cream text-ink shadow-[3px_3px_0_var(--color-ink)]" : "border-transparent bg-night-2 hover:bg-night-3"
                } ${p.enabled ? "" : "opacity-60"}`}
              >
                <span className="font-black">
                  {p.title} {p.adult && <span className="text-xs text-buoy">🔞</span>}
                </span>
                <span className="text-xs opacity-70">
                  ✅ {p.counts.approved}
                  {p.counts.draft > 0 && <span className="ml-2 font-bold">📝 {p.counts.draft}</span>}
                  {!p.enabled && <span className="ml-2">⏸ вимкнено</span>}
                </span>
              </motion.button>
            ))}
          </AnimatePresence>
          {packs.length === 0 && game && <p className="px-1 text-sm text-cream/40">Наборів ще немає.</p>}
        </aside>

        <section className="min-w-0">
          {pack && meta ? (
            <PackPanel
              key={pack.id}
              pack={pack}
              ai={meta.ai}
              notify={notify}
              onPackChanged={() => game && loadPacks(game)}
              onPackDeleted={() => {
                notify("Набір видалено");
                if (game) loadPacks(game, undefined);
                setPackId(null);
              }}
            />
          ) : (
            <div className="grid h-64 place-items-center rounded-3xl border-[3px] border-dashed border-cream/15 text-cream/40">
              Виберіть або створіть набір
            </div>
          )}
        </section>
      </div>

      {creating && game && (
        <NewPackDialog
          game={game}
          onClose={() => setCreating(false)}
          onCreated={(p) => {
            setCreating(false);
            notify("Набір створено");
            loadPacks(game, p.id);
          }}
        />
      )}
      <Toast text={toast} />
    </div>
  );
}

function NewPackDialog({ game, onClose, onCreated }: { game: string; onClose: () => void; onCreated: (p: PackView) => void }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [adult, setAdult] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Modal title="Новий набір" onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            onCreated(await adminApi.createPack({ game, title: title.trim(), description: description.trim(), adult }));
          } catch (err) {
            setError((err as Error).message);
          }
        }}
      >
        <input className="field" placeholder="Назва, напр. «Корпоратив»" autoFocus maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
        <textarea className="field min-h-20" placeholder="Опис (необов'язково)" maxLength={300} value={description} onChange={(e) => setDescription(e.target.value)} />
        <Toggle on={adult} onChange={setAdult} label="🔞 Лише 18+ (з'являється в грі, тільки якщо ведучий увімкне режим 18+)" />
        <ErrorBox error={error} />
        <div className="flex justify-end gap-3">
          <button type="button" className="btn-sm bg-night-3" onClick={onClose}>
            Скасувати
          </button>
          <button className="btn-sm bg-sun text-ink" disabled={!title.trim()}>
            Створити
          </button>
        </div>
      </form>
    </Modal>
  );
}
