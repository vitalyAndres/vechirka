import { useMemo, useState, type FormEvent } from "react";
import { CONTENT_SPECS, type ItemStatus, type ItemView } from "@vechirka/shared";
import { ErrorBox, Modal } from "./Modal";

type FormValues = Record<string, string>;

function toForm(fields: { key: string; type: string }[], data?: Record<string, unknown>): FormValues {
  const out: FormValues = {};
  for (const f of fields) {
    const v = data?.[f.key];
    out[f.key] = Array.isArray(v) ? v.join(" | ") : v == null ? "" : String(v);
  }
  return out;
}

/** Форма елемента, побудована за описом полів гри */
export function ItemEditor({
  game,
  item,
  onSave,
  onClose,
}: {
  game: string;
  item: ItemView | null;
  onSave: (data: Record<string, unknown>, status: ItemStatus) => Promise<void>;
  onClose: () => void;
}) {
  const spec = CONTENT_SPECS[game];
  const [values, setValues] = useState<FormValues>(() => {
    const init = toForm(spec.fields, item?.data);
    for (const f of spec.fields) if (f.type === "select" && !init[f.key]) init[f.key] = f.options?.[0]?.value ?? "";
    return init;
  });
  const [status, setStatus] = useState<ItemStatus>(item?.status ?? "approved");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [touched, setTouched] = useState(false);
  const check = useMemo(() => spec.validate(values), [spec, values]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (!check.ok) return;
    setBusy(true);
    setError(null);
    try {
      await onSave(check.data as Record<string, unknown>, status);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <Modal title={item ? `Редагувати ${spec.itemAcc ?? spec.itemName}` : (spec.itemNew ?? `Нове ${spec.itemName}`)} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        {spec.fields.map((f, i) => (
          <label key={f.key} className="flex flex-col gap-1">
            <span className="text-sm font-black">
              {f.label}
              {f.required && <span className="text-buoy"> *</span>}
            </span>
            {f.type === "textarea" ? (
              <textarea
                className="field min-h-20 resize-y"
                autoFocus={i === 0}
                maxLength={f.max}
                placeholder={f.placeholder}
                value={values[f.key]}
                onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}
              />
            ) : f.type === "select" ? (
              <select className="field" value={values[f.key]} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}>
                {f.options?.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            ) : (
              <input
                className="field"
                autoFocus={i === 0}
                maxLength={f.max}
                placeholder={f.type === "list" ? "варіант 1 | варіант 2" : f.placeholder}
                value={values[f.key]}
                onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}
              />
            )}
            {f.hint && <span className="text-xs text-cream/55">{f.hint}</span>}
          </label>
        ))}
        <label className="flex items-center gap-3 text-sm font-black">
          Статус
          <select className="field w-auto" value={status} onChange={(e) => setStatus(e.target.value as ItemStatus)}>
            <option value="approved">✅ Схвалено — потрапляє в гру</option>
            <option value="draft">📝 Чернетка</option>
          </select>
        </label>
        <ErrorBox error={error ?? (touched && !check.ok ? check.error : null)} />
        <div className="flex justify-end gap-3">
          <button type="button" className="btn-sm bg-night-3" onClick={onClose}>
            Скасувати
          </button>
          <button className="btn-sm bg-sun text-ink" disabled={busy}>
            {busy ? "Зберігаю…" : "💾 Зберегти"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
