import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CONTENT_SPECS, type ItemStatus, type ItemView, type PackView } from "@vechirka/shared";
import { adminApi } from "./api";
import { ErrorBox, Toggle } from "./Modal";
import { ItemEditor } from "./ItemEditor";
import { WherePhotoEditor } from "./WherePhotoEditor";
import { ItemPreview } from "./ItemPreview";
import { ImportDialog } from "./ImportDialog";
import { GenerateDialog } from "./GenerateDialog";
import { ImageSearchDialog } from "./ImageSearchDialog";

type Filter = "all" | ItemStatus;
type Dialog = { kind: "edit"; item: ItemView | null } | { kind: "import" } | { kind: "generate" } | { kind: "images" } | null;

export function PackPanel({
  pack,
  ai,
  onPackChanged,
  onPackDeleted,
  notify,
}: {
  pack: PackView;
  ai: { configured: boolean; max: number };
  onPackChanged: () => void;
  onPackDeleted: () => void;
  notify: (text: string) => void;
}) {
  const spec = CONTENT_SPECS[pack.game];
  const [items, setItems] = useState<ItemView[] | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState<Dialog>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setItems(await adminApi.items(pack.id));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [pack.id]);

  useEffect(() => {
    setItems(null);
    setSelected(new Set());
    setFilter("all");
    setQuery("");
    setError(null);
    load();
  }, [load]);

  const refresh = async () => {
    await load();
    onPackChanged();
  };

  async function act<T>(fn: () => Promise<T>, done?: (r: T) => void) {
    setError(null);
    try {
      const r = await fn();
      done?.(r);
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (items ?? []).filter(
      (it) => (filter === "all" || it.status === filter) && (!q || spec.summary(it.data).toLowerCase().includes(q)),
    );
  }, [items, filter, query, spec]);

  const drafts = (items ?? []).filter((i) => i.status === "draft");
  const selIds = [...selected].filter((id) => visible.some((v) => v.id === id));
  const allSelected = visible.length > 0 && selIds.length === visible.length;

  const toggleSel = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const bulk = (ids: string[], action: ItemStatus | "delete") => {
    if (action === "delete" && !confirm(`Видалити ${ids.length} шт.? Це не можна скасувати.`)) return;
    act(
      () => adminApi.bulk(ids, action),
      (r) => {
        setSelected(new Set());
        notify(action === "delete" ? `Видалено: ${r.changed}` : action === "approved" ? `Схвалено: ${r.changed}` : `У чернетки: ${r.changed}`);
      },
    );
  };

  const Editor = spec.photo ? WherePhotoEditor : ItemEditor;

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <PackHeader pack={pack} onChanged={onPackChanged} onDeleted={onPackDeleted} setError={setError} />

      <div className="flex flex-wrap items-center gap-2">
        {spec.media ? (
          <>
            <button className="btn-sm bg-sun text-ink" onClick={() => setDialog({ kind: "images" })} data-testid="pp-open-search">
              🔎 Пошук картинок (Pixabay)
            </button>
            <a className="btn-sm bg-night-3" href={adminApi.exportUrl(pack.id)} download>
              📤 Список авторів (CSV)
            </a>
          </>
        ) : (
          <>
            <button className="btn-sm bg-sun text-ink" onClick={() => setDialog({ kind: "edit", item: null })}>
              ＋ Додати {spec.itemAcc ?? spec.itemName}
            </button>
            {!spec.photo && (
              <button className="btn-sm bg-sky text-ink" onClick={() => setDialog({ kind: "import" })}>
                📥 Імпорт CSV
              </button>
            )}
            <a className="btn-sm bg-night-3" href={adminApi.exportUrl(pack.id)} download>
              📤 Експорт CSV
            </a>
            {!spec.photo && (
              <button className="btn-sm bg-grape text-cream" onClick={() => setDialog({ kind: "generate" })} title={ai.configured ? "" : "ANTHROPIC_API_KEY не задано"}>
                ✨ Згенерувати ШІ
              </button>
            )}
          </>
        )}
        {drafts.length > 0 && (
          <button className="btn-sm ml-auto bg-mint text-ink" onClick={() => bulk(drafts.map((d) => d.id), "approved")}>
            ✅ Схвалити всі чернетки ({drafts.length})
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex overflow-hidden rounded-xl border-2 border-ink">
          {(
            [
              ["all", `Усі ${pack.counts.total}`],
              ["draft", `📝 Чернетки ${pack.counts.draft}`],
              ["approved", `✅ Схвалені ${pack.counts.approved}`],
            ] as [Filter, string][]
          ).map(([f, label]) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-3 py-1.5 text-sm font-black transition ${filter === f ? "bg-cream text-ink" : "bg-night-2 hover:bg-night-3"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <input className="field max-w-xs flex-1 py-1.5" placeholder="🔎 Пошук…" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>

      {spec.tip && <p className="text-sm text-cream/60">{spec.tip}</p>}

      <ErrorBox error={error} />

      {selIds.length > 0 && (
        <motion.div
          initial={{ y: -8, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="sticker-sm sticky top-2 z-10 flex flex-wrap items-center gap-2 bg-night-3 px-3 py-2"
        >
          <span className="mr-2 text-sm font-black">Вибрано: {selIds.length}</span>
          <button className="btn-sm bg-mint text-ink" onClick={() => bulk(selIds, "approved")}>
            ✅ Схвалити
          </button>
          <button className="btn-sm bg-night-2" onClick={() => bulk(selIds, "draft")}>
            📝 У чернетки
          </button>
          <button className="btn-sm bg-buoy text-white" onClick={() => bulk(selIds, "delete")}>
            🗑 Видалити
          </button>
          <button className="btn-sm ml-auto bg-transparent" onClick={() => setSelected(new Set())}>
            Скасувати
          </button>
        </motion.div>
      )}

      {items === null ? (
        <div className="py-10 text-center text-cream/50">Завантаження…</div>
      ) : visible.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-3xl border-[3px] border-dashed border-cream/15 py-12 text-center text-cream/50">
          <span className="text-4xl">🫙</span>
          {items.length === 0
            ? spec.media
              ? "Порожньо. Знайдіть картинки через «Пошук картинок»."
              : spec.photo
                ? "Порожньо. Додайте фото вулиць, закладів і дворів, які знає ваша компанія. Для режиму «Своє місто» треба хоча б три."
                : "Порожньо. Додайте вручну, імпортуйте CSV або згенеруйте з ШІ."
            : "Нічого не знайдено."}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <label className="flex items-center gap-2 px-3 text-sm text-cream/60">
            <input
              type="checkbox"
              checked={allSelected}
              onChange={() => setSelected(allSelected ? new Set() : new Set(visible.map((v) => v.id)))}
            />
            Вибрати всі ({visible.length})
          </label>
          <AnimatePresence initial={false}>
            {visible.map((it) => (
              <motion.div
                key={it.id}
                layout="position"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, height: 0 }}
                className={`group flex items-start gap-3 rounded-2xl border-2 px-3 py-2.5 ${
                  it.status === "draft" ? "border-dashed border-sun/50 bg-night-2/60" : "border-ink bg-night-2"
                } ${selected.has(it.id) ? "ring-2 ring-sky" : ""}`}
              >
                <input type="checkbox" className="mt-1.5" checked={selected.has(it.id)} onChange={() => toggleSel(it.id)} />
                <div className="min-w-0 flex-1">
                  <ItemPreview game={pack.game} item={it} />
                  <div className="mt-1 text-xs text-cream/40">
                    {it.status === "draft" ? "📝 чернетка" : "✅ схвалено"} · {spec.media && it.source === "manual" ? (String(it.data.id).startsWith("px-") ? "з Pixabay" : "з Openverse") : (SOURCES[it.source] ?? it.source)}
                  </div>
                </div>
                <div className="flex shrink-0 gap-1">
                  {it.status === "draft" ? (
                    <IconBtn title="Схвалити" onClick={() => act(() => adminApi.updateItem(it.id, { status: "approved" }))}>
                      ✅
                    </IconBtn>
                  ) : (
                    <IconBtn title="Повернути в чернетки" onClick={() => act(() => adminApi.updateItem(it.id, { status: "draft" }))}>
                      📝
                    </IconBtn>
                  )}
                  {!spec.media && (
                    <IconBtn title="Редагувати" onClick={() => setDialog({ kind: "edit", item: it })}>
                      ✏️
                    </IconBtn>
                  )}
                  <IconBtn title="Видалити" onClick={() => bulk([it.id], "delete")}>
                    🗑
                  </IconBtn>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      {dialog?.kind === "edit" && (
        <Editor
          game={pack.game}
          item={dialog.item}
          onClose={() => setDialog(null)}
          onSave={async (data, status) => {
            if (dialog.item) await adminApi.updateItem(dialog.item.id, { data, status });
            else await adminApi.createItem(pack.id, data, status);
            setDialog(null);
            notify(dialog.item ? "Збережено" : "Додано");
            await refresh();
          }}
        />
      )}
      {dialog?.kind === "images" && (
        <ImageSearchDialog
          pack={pack}
          onClose={() => setDialog(null)}
          onDone={(r) => {
            setDialog(null);
            notify(`🖼️ Додано: ${r.added}${r.duplicates ? ` · уже були: ${r.duplicates}` : ""}${r.failed ? ` · не завантажилися: ${r.failed}` : ""}`);
            refresh();
          }}
        />
      )}
      {dialog?.kind === "import" && (
        <ImportDialog
          pack={pack}
          onClose={() => setDialog(null)}
          onDone={(n) => {
            setDialog(null);
            notify(`Імпортовано: ${n}`);
            refresh();
          }}
        />
      )}
      {dialog?.kind === "generate" && (
        <GenerateDialog
          pack={pack}
          aiConfigured={ai.configured}
          max={ai.max}
          onClose={() => setDialog(null)}
          onDone={(r) => {
            setDialog(null);
            notify(`✨ Нових чернеток: ${r.added}${r.rejected.length ? ` · відкинуто: ${r.rejected.length}` : ""}`);
            setFilter("draft");
            refresh();
          }}
        />
      )}
    </div>
  );
}

const SOURCES: Record<string, string> = { seed: "базовий набір", manual: "вручну", import: "імпорт", ai: "✨ ШІ" };

function IconBtn({ title, onClick, children }: { title: string; onClick: () => void; children: string }) {
  return (
    <button title={title} aria-label={title} onClick={onClick} className="rounded-lg px-1.5 py-1 text-lg transition hover:bg-night-3">
      {children}
    </button>
  );
}

function PackHeader({
  pack,
  onChanged,
  onDeleted,
  setError,
}: {
  pack: PackView;
  onChanged: () => void;
  onDeleted: () => void;
  setError: (e: string | null) => void;
}) {
  const [title, setTitle] = useState(pack.title);
  const [description, setDescription] = useState(pack.description);
  useEffect(() => {
    setTitle(pack.title);
    setDescription(pack.description);
  }, [pack.id, pack.title, pack.description]);

  const save = async (patch: Parameters<typeof adminApi.updatePack>[1]) => {
    setError(null);
    try {
      await adminApi.updatePack(pack.id, patch);
      onChanged();
    } catch (e) {
      setError((e as Error).message);
      setTitle(pack.title);
      setDescription(pack.description);
    }
  };

  const dirty = title.trim() !== pack.title || description.trim() !== pack.description;

  return (
    <div className="card flex flex-col gap-3 p-5">
      <div className="flex flex-wrap items-center gap-3">
        <input
          aria-label="Назва набору"
          className="font-display min-w-0 flex-1 rounded-lg bg-transparent px-1 text-2xl font-black outline-none hover:bg-night-3/50 focus:bg-night-3"
          value={title}
          maxLength={80}
          onChange={(e) => setTitle(e.target.value)}
        />
        {pack.adult && <span className="rounded-lg bg-buoy px-2 py-0.5 text-sm font-black text-white">🔞 18+</span>}
        {!pack.enabled && <span className="rounded-lg bg-night-3 px-2 py-0.5 text-sm font-black">⏸ вимкнено</span>}
      </div>
      <textarea
        aria-label="Опис набору"
        className="min-h-10 resize-y rounded-lg bg-transparent px-1 text-sm text-cream/80 outline-none hover:bg-night-3/50 focus:bg-night-3"
        placeholder="Опис (необов'язково)"
        value={description}
        maxLength={300}
        onChange={(e) => setDescription(e.target.value)}
      />
      <div className="flex flex-wrap items-center gap-5">
        <Toggle on={pack.enabled} onChange={(v) => save({ enabled: v })} label="Увімкнено в грі" />
        <Toggle on={pack.adult} onChange={(v) => save({ adult: v })} label="🔞 Лише 18+" />
        <span className="text-sm text-cream/50">
          У грі: <b className="text-mint">{pack.counts.approved}</b> схвалених
        </span>
        <div className="ml-auto flex gap-2">
          {dirty && (
            <button className="btn-sm bg-sun text-ink" disabled={!title.trim()} onClick={() => save({ title: title.trim(), description: description.trim() })}>
              💾 Зберегти
            </button>
          )}
          <button
            className="btn-sm bg-transparent text-buoy"
            onClick={async () => {
              if (!confirm(`Видалити набір «${pack.title}» разом з усіма ${pack.counts.total} елементами?`)) return;
              try {
                await adminApi.deletePack(pack.id);
                onDeleted();
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          >
            🗑 Видалити набір
          </button>
        </div>
      </div>
    </div>
  );
}
