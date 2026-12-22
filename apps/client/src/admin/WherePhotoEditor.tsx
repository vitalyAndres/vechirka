import { useEffect, useState, type FormEvent } from "react";
import { WHERE, whereSpec, type ItemStatus, type ItemView, type LatLon, type WherePhotoData } from "@vechirka/shared";
import { PickPhoto, PinPicker } from "../games/where/PhotoPin";
import { adminApi } from "./api";
import { ErrorBox, Modal } from "./Modal";

/** Фото знайомого місця: картинка, назва й мітка на мапі */
export function WherePhotoEditor({ item, onSave, onClose }: { item: ItemView | null; onSave: (data: Record<string, unknown>, status: ItemStatus) => Promise<void>; onClose: () => void }) {
  const d = item?.data as WherePhotoData | undefined;
  const [photo, setPhoto] = useState<{ base64: string; url: string } | null>(null);
  const [name, setName] = useState(d?.name ?? "");
  const [note, setNote] = useState(d?.note ?? "");
  const [at, setAt] = useState<LatLon | null>(d ? [d.lat, d.lon] : null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Поле виправили — стара помилка більше не потрібна
  useEffect(() => setError(null), [photo, name, note, at]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const fake = d?.img ?? "0".repeat(24);
    const check = whereSpec.validate({ img: photo || d ? fake : "", name, note, lat: at?.[0], lon: at?.[1] });
    if (!check.ok) return setError(check.error);
    setBusy(true);
    try {
      const img = photo ? (await adminApi.wherePhoto(photo.base64)).id : d!.img;
      await onSave({ ...check.data, img }, item?.status ?? "approved");
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <Modal title={item ? "Редагувати фото" : "Нове фото"} onClose={onClose} wide>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div className="flex gap-4">
          <PickPhoto url={photo?.url ?? (d ? adminApi.wherePhotoUrl(d.img) : null)} onPick={setPhoto} className="h-52 w-72 shrink-0" />
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-sm font-black">
                Що це за місце<span className="text-buoy"> *</span>
              </span>
              <input className="field" value={name} maxLength={WHERE.captionMax} onChange={(e) => setName(e.target.value)} placeholder="Кав'ярня, де ніколи немає місць" data-testid="where-name" />
              <span className="text-xs text-cream/55">Покажемо після відповідей</span>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-sm font-black">Примітка</span>
              <textarea className="field min-h-20 resize-y" value={note} maxLength={160} onChange={(e) => setNote(e.target.value)} placeholder="Історія чи локальний мем до відповіді" />
            </label>
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-sm font-black">
            Мітка на мапі<span className="text-buoy"> *</span>
          </span>
          <PinPicker at={at} onPin={setAt} face="📍" color="#ffc83d" className="h-80" />
        </div>
        <ErrorBox error={error} />
        <div className="flex justify-end gap-3">
          <button type="button" className="btn-sm bg-night-3" onClick={onClose}>
            Скасувати
          </button>
          <button className="btn-sm bg-sun text-ink" disabled={busy} data-testid="where-save">
            {busy ? "Зберігаю…" : "💾 Зберегти"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
