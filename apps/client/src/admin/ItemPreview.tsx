import { formatWithUnit, ppCredit, type ItemView, type PPImageData, type SingSongData } from "@vechirka/shared";
import { adminApi } from "./api";
import { QuestionText } from "../components/Question";

const list = (v: unknown) => (Array.isArray(v) ? (v as string[]) : []);

/** Як елемент виглядає у списку адмінки */
export function ItemPreview({ game, item }: { game: string; item: ItemView }) {
  const d = item.data as Record<string, unknown>;
  if (game === "bluff") {
    return (
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="rounded-md bg-grape px-1.5 text-xs font-black text-cream">{String(d.category)}</span>
          <QuestionText text={String(d.text)} className="inline text-base font-bold" />
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-sm">
          <span>
            <span className="text-cream/50">Правда:</span> <b className="text-mint">{String(d.answer)}</b>
            {list(d.accept).length > 0 && <span className="text-cream/50"> ({list(d.accept).join(", ")})</span>}
          </span>
          {list(d.decoys).length > 0 && (
            <span>
              <span className="text-cream/50">Брехня гри:</span> {list(d.decoys).join(" · ")}
            </span>
          )}
        </div>
        {d.note ? <div className="truncate text-xs text-cream/45">📎 {String(d.note)}</div> : null}
      </div>
    );
  }
  if (game === "where") {
    return (
      <div className="flex min-w-0 items-center gap-3">
        <img src={adminApi.wherePhotoUrl(String(d.img))} alt="" loading="lazy" className="h-16 w-24 shrink-0 rounded-lg border-2 border-ink object-cover" />
        <div className="min-w-0">
          <div className="font-bold">{String(d.name)}</div>
          {d.note ? <div className="text-sm text-cream/60">{String(d.note)}</div> : null}
          <div className="text-xs text-cream/45">
            {Number(d.lat).toFixed(4)}, {Number(d.lon).toFixed(4)}
          </div>
        </div>
      </div>
    );
  }
  if (game === "duel") {
    const parts = String(d.text).split("{name}");
    return (
      <div className="flex min-w-0 items-baseline gap-2">
        <span className={`shrink-0 rounded-md px-1.5 text-xs font-black text-ink ${d.kind === "showdown" ? "bg-tangerine" : "bg-pink"}`}>
          {d.kind === "showdown" ? "⚔️ фінал" : "🥊 дуель"}
        </span>
        <span className="font-bold">
          {parts.map((p, i) => (
            <span key={i}>
              {p}
              {i < parts.length - 1 && <span className="rounded bg-sky/30 px-1 text-sky">ім'я</span>}
            </span>
          ))}
        </span>
      </div>
    );
  }
  if (game === "quiz" || game === "wagon") {
    return (
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="rounded-md bg-grape px-1.5 text-xs font-black text-cream">{String(d.category)}</span>
          <span className="font-bold">{String(d.text)}</span>
        </div>
        <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-sm">
          <b className="text-mint">✓ {String(d.answer)}</b>
          {list(d.wrong).map((w) => (
            <span key={w} className="text-cream/55">
              ✗ {w}
            </span>
          ))}
        </div>
        {d.note ? <div className="truncate text-xs text-cream/45">📎 {String(d.note)}</div> : null}
      </div>
    );
  }
  if (game === "alias") {
    const level = { easy: "🟢 Легкий", medium: "🟡 Середній", hard: "🔴 Складний" }[String(d.level)] ?? String(d.level);
    return (
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="rounded-md bg-grape px-1.5 text-xs font-black text-cream">{level}</span>
          <b className="font-display text-lg text-mint">{String(d.word)}</b>
          {list(d.accept).length > 0 && <span className="text-sm text-cream/50">({list(d.accept).join(", ")})</span>}
        </div>
        <ol className="flex flex-col gap-0.5 text-sm text-cream/80">
          {list(d.clues).map((c, i) => (
            <li key={i}>
              <span className="text-cream/40">{i + 1}.</span> {c}
            </li>
          ))}
        </ol>
        {d.note ? <div className="truncate text-xs text-cream/45">📎 {String(d.note)}</div> : null}
      </div>
    );
  }
  if (game === "sing") {
    const s = d as unknown as SingSongData;
    const say = [s.say1, s.say2, s.say3].filter(Boolean);
    return (
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <b className="text-mint">{s.title}</b>
          <span className="text-sm text-cream/70">{[s.by || "народна", s.year].filter(Boolean).join(", ")}</span>
        </div>
        {say.length > 0 && <div className="text-sm text-cream/80">{say.join(" / ")}</div>}
        {s.kind && (
          <div className="text-sm text-cream/60">
            <b>{s.kind}.</b> {[s.doc1, s.doc2, s.doc3].join(" ")}
          </div>
        )}
      </div>
    );
  }
  if (game === "wisdom") {
    return (
      <div className="flex min-w-0 flex-col gap-1">
        <div>
          <span className="font-bold">{String(d.start)}…</span> <b className="text-mint">{String(d.ending)}</b>
        </div>
        {d.note ? <div className="truncate text-xs text-cream/45">📎 {String(d.note)}</div> : null}
      </div>
    );
  }
  if (game === "closer") {
    const n = typeof d.answer === "number" ? d.answer : Number(d.answer);
    return (
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="rounded-md bg-grape px-1.5 text-xs font-black text-cream">{String(d.category)}</span>
          <span className="font-bold">{String(d.text)}</span>
        </div>
        <b className="font-display text-lg text-mint">= {formatWithUnit(n, String(d.unit ?? ""))}</b>
        {d.note ? <div className="truncate text-xs text-cream/45">📎 {String(d.note)}</div> : null}
      </div>
    );
  }
  if (game === "powerpointer") {
    const img = d as unknown as PPImageData;
    return (
      <div className="flex min-w-0 items-center gap-3">
        <img src={adminApi.ppPreviewUrl(img.id)} alt="" loading="lazy" className="h-20 w-32 shrink-0 rounded-lg border-2 border-ink bg-ink/30 object-cover" />
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate font-bold">{img.title || "Без назви"}</span>
          <span className="truncate text-sm text-cream/60">📷 {ppCredit(img)}</span>
          {img.url && (
            <a href={img.url} target="_blank" rel="noreferrer" className="text-xs text-sky hover:underline">
              Оригінал ↗
            </a>
          )}
        </div>
      </div>
    );
  }
  return <pre className="text-xs">{JSON.stringify(d)}</pre>;
}
