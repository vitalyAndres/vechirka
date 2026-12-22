import { useRef, useState } from "react";
import { WHERE, WHERE_CITIES, type LatLon, type WhereBox } from "@vechirka/shared";
import { AtlasMap } from "./AtlasMap";
import { drawPin } from "./atlas";

const CITY_KEY = "vk.where.city";
const COUNTRY: WhereBox = [21.6, 44.2, 40.6, 52.6];
const around = (la: number, lo: number, r = 0.055): WhereBox => [lo - r * 1.5, la - r, lo + r * 1.5, la + r];

/** Зменшує фото в браузері до розміру, який пролазить у кімнату. Поворот з камери враховує сам браузер */
export async function shrinkPhoto(file: Blob): Promise<{ base64: string; url: string }> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement("canvas");
    for (const side of [1400, 1100, 820, 600]) {
      const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
      canvas.width = Math.max(1, Math.round(img.naturalWidth * k));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * k));
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      for (const q of [0.84, 0.7]) {
        const out = canvas.toDataURL("image/jpeg", q);
        const base64 = out.slice(out.indexOf(",") + 1);
        if (base64.length * 0.75 <= WHERE.photoBytes) return { base64, url: out };
      }
    }
    throw new Error("завелике");
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Кнопка вибору фото: камера або галерея */
export function PickPhoto({ url, onPick, className = "" }: { url: string | null; onPick: (p: { base64: string; url: string }) => void; className?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<"" | "busy" | "bad">("");
  return (
    <div className={className}>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        data-testid="where-file"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          setState("busy");
          try {
            onPick(await shrinkPhoto(f));
            setState("");
          } catch {
            setState("bad");
          }
        }}
      />
      <button type="button" onClick={() => input.current?.click()} className="sticker-sm relative grid h-full w-full place-items-center overflow-hidden bg-night-2 p-0 text-center" aria-label={url ? "Обрати інше фото" : "Обрати фото"}>
        {url ? (
          <>
            <img src={url} alt="" className="absolute inset-0 h-full w-full object-cover" />
            <span className="absolute right-1.5 bottom-1.5 rounded-lg bg-ink/80 px-2 py-1 text-xs font-bold text-white">замінити</span>
          </>
        ) : (
          <span className="px-3 font-bold">
            <span className="block text-4xl">📷</span>
            {state === "busy" ? "Готую фото…" : state === "bad" ? "Це фото не відкривається. Спробуй інше" : "Обрати фото"}
          </span>
        )}
      </button>
    </div>
  );
}

/** Мапа міста з міткою: спершу обери місто, далі — торкнися місця */
export function PinPicker({ at, onPin, face, color, className = "", box }: { at: LatLon | null; onPin: (at: LatLon) => void; face: string; color: string; className?: string; box?: WhereBox }) {
  const [city, setCity] = useState(() => localStorage.getItem(CITY_KEY) ?? "");
  const found = WHERE_CITIES.find(([n]) => n === city);
  const [start] = useState<WhereBox | null>(() => box ?? (at ? around(at[0], at[1], 0.012) : null));
  const [moved, setMoved] = useState(false);
  const view = !moved && start ? start : found ? around(found[1], found[2]) : COUNTRY;
  return (
    <div className={`sticker-sm relative overflow-hidden !rounded-xl ${className}`}>
      <AtlasMap
        map="city"
        box={view}
        className="h-full w-full"
        testid="where-pin-map"
        onTap={onPin}
        paint={(ctx, v) => {
          if (!at) return;
          const [x, y] = v.project(at);
          drawPin(ctx, x, y, 18, color, face);
        }}
      />
      <select
        aria-label="Місто"
        value={city}
        onChange={(e) => {
          setCity(e.target.value);
          setMoved(true);
          localStorage.setItem(CITY_KEY, e.target.value);
        }}
        className="absolute top-2 left-2 rounded-lg border-[3px] border-[#1d2b33] bg-white px-2 py-1.5 text-base font-bold text-[#1d2b33]"
      >
        <option value="">Уся Україна</option>
        {WHERE_CITIES.map(([n]) => (
          <option key={n}>{n}</option>
        ))}
      </select>
    </div>
  );
}
