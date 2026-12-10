import { useRef, useState, type FormEvent } from "react";
import { motion } from "framer-motion";
import { ppCredit, type PackView, type PPAddReport, type PPImageData, type PPSearchResult } from "@vechirka/shared";
import { adminApi } from "./api";
import { ErrorBox, Modal } from "./Modal";

/** Підказки для пошуку: англійською Openverse знаходить набагато більше */
const IDEAS = [
  "taxidermy", "garden gnome", "mannequin", "rubber chicken", "goat", "llama", "clown", "creepy doll",
  "vintage advertisement", "scarecrow", "inflatable", "strange sculpture", "mascot costume", "victorian photograph",
  "giant vegetable", "pigeon", "weird hat", "retro robot",
];

const pick = ({ id, title, creator, license, licenseVersion, source, url }: PPSearchResult): PPImageData => ({
  id,
  title,
  creator,
  license,
  licenseVersion,
  source,
  url,
});

/** Пошук картинок у відкритій бібліотеці Openverse: позначте придатні — і вони підуть у набір */
export function ImageSearchDialog({ pack, onClose, onDone }: { pack: PackView; onClose: () => void; onDone: (r: PPAddReport) => void }) {
  const [q, setQ] = useState("");
  const [free, setFree] = useState(false);
  const [results, setResults] = useState<PPSearchResult[] | null>(null);
  const [page, setPage] = useState(1);
  const [pageCount, setPageCount] = useState(0);
  const [total, setTotal] = useState(0);
  const [chosen, setChosen] = useState<Map<string, PPImageData>>(new Map());
  const [busy, setBusy] = useState<"search" | "more" | "add" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const lastQuery = useRef({ q: "", free: false });

  async function search(query: string, p: number) {
    const text = query.trim();
    if (!text) return;
    setBusy(p === 1 ? "search" : "more");
    setError(null);
    try {
      const r = await adminApi.ppSearch(text, p, free);
      lastQuery.current = { q: text, free };
      setResults((prev) => (p === 1 ? r.results : [...(prev ?? []), ...r.results.filter((x) => !prev?.some((y) => y.id === x.id))]));
      setPage(p);
      setPageCount(r.pageCount);
      setTotal(r.total);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    search(q, 1);
  };

  const toggle = (r: PPSearchResult) =>
    setChosen((m) => {
      const n = new Map(m);
      if (n.has(r.id)) n.delete(r.id);
      else n.set(r.id, pick(r));
      return n;
    });

  async function add() {
    setBusy("add");
    setError(null);
    try {
      onDone(await adminApi.ppAdd(pack.id, [...chosen.values()]));
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  }

  return (
    <Modal title={`🔎 Картинки для «${pack.title}»`} onClose={busy === "add" ? () => {} : onClose} wide>
      <p className="text-sm text-cream/75">
        Пошук у відкритій бібліотеці <b>Openverse</b> (Wikimedia Commons, Flickr, музеї; Creative Commons і суспільне надбання). Позначте
        картинки, про які смішно розповідати, — у грі асистент обиратиме лише з відібраних. Англійською знаходиться значно більше.
      </p>
      <form onSubmit={submit} className="flex flex-wrap items-center gap-2">
        <input
          className="field min-w-0 flex-1"
          autoFocus
          maxLength={100}
          placeholder="Наприклад: taxidermy, garden gnome, клоун…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          data-testid="pp-search-input"
        />
        <button className="btn-sm bg-sun text-ink" disabled={!q.trim() || busy !== null} data-testid="pp-search">
          {busy === "search" ? "Шукаю…" : "🔎 Шукати"}
        </button>
      </form>
      <div className="flex flex-wrap items-center gap-1.5">
        <label className="mr-2 flex items-center gap-1.5 text-sm font-bold">
          <input type="checkbox" checked={free} onChange={(e) => setFree(e.target.checked)} />
          Лише суспільне надбання й CC0
        </label>
        {IDEAS.map((idea) => (
          <button
            key={idea}
            type="button"
            className="rounded-lg bg-night-3 px-2 py-0.5 text-xs font-bold text-cream/80 transition hover:bg-grape"
            onClick={() => {
              setQ(idea);
              search(idea, 1);
            }}
          >
            {idea}
          </button>
        ))}
      </div>

      <ErrorBox error={error} />

      {results !== null &&
        (results.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed border-cream/15 py-10 text-center text-cream/50">Нічого не знайдено. Спробуйте англійською.</div>
        ) : (
          <>
            <div className="text-xs text-cream/50">
              Знайдено {total > results.length ? `понад ${total}` : results.length} · клацніть, щоб позначити
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {results.map((r) => {
                const on = chosen.has(r.id);
                return (
                  <motion.button
                    key={r.id}
                    type="button"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    disabled={r.inLibrary}
                    onClick={() => toggle(r)}
                    data-testid="pp-result"
                    className={`group relative flex flex-col overflow-hidden rounded-xl border-2 bg-night-2 text-left transition ${
                      on ? "border-sun ring-4 ring-sun" : "border-ink hover:border-cream/40"
                    } ${r.inLibrary ? "cursor-default opacity-50" : ""}`}
                  >
                    <img src={adminApi.ppPreviewUrl(r.id)} alt={r.title} loading="lazy" className="aspect-[4/3] w-full bg-ink/40 object-cover" />
                    {on && <span className="absolute top-2 right-2 rounded-full bg-sun px-2 py-0.5 text-sm font-black text-ink">✓</span>}
                    {r.inLibrary && <span className="absolute top-2 left-2 rounded-lg bg-mint px-2 py-0.5 text-xs font-black text-ink">уже є</span>}
                    <div className="flex min-w-0 flex-col px-2 py-1.5">
                      <span className="truncate text-xs font-bold">{r.title || "Без назви"}</span>
                      <span className="truncate text-[0.65rem] text-cream/50">{ppCredit(r)}</span>
                    </div>
                  </motion.button>
                );
              })}
            </div>
            {page < pageCount && (
              <button className="btn-sm self-center bg-night-3" disabled={busy !== null} onClick={() => search(lastQuery.current.q, page + 1)}>
                {busy === "more" ? "Завантажую…" : "Показати ще"}
              </button>
            )}
          </>
        ))}

      <div className="sticky bottom-0 -mx-6 -mb-5 flex items-center justify-end gap-3 border-t-2 border-ink/60 bg-night-2 px-6 py-3">
        <span className="mr-auto text-sm font-black">
          {chosen.size ? `Позначено: ${chosen.size}` : "Нічого не позначено"}
          {chosen.size > 0 && (
            <button type="button" className="ml-3 text-xs font-bold text-cream/50 hover:text-cream" onClick={() => setChosen(new Map())}>
              зняти всі
            </button>
          )}
        </span>
        <button className="btn-sm bg-night-3" onClick={onClose} disabled={busy === "add"}>
          Скасувати
        </button>
        <button className="btn-sm bg-mint text-ink" disabled={!chosen.size || busy !== null} onClick={add} data-testid="pp-add">
          {busy === "add" ? "Завантажую картинки…" : `＋ Додати в набір (${chosen.size})`}
        </button>
      </div>
    </Modal>
  );
}
