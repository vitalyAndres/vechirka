import { useState } from "react";
import { motion } from "framer-motion";
import type { GenerateReport, GenerateRequest, PackView } from "@vechirka/shared";
import { adminApi } from "./api";
import { ErrorBox, Modal } from "./Modal";

const LOADING = ["Читаю наявні питання…", "Вигадую…", "Відкидаю банальне…", "Перевіряю факти…", "Шліфую формулювання…"];

export function GenerateDialog({
  pack,
  aiConfigured,
  max,
  onClose,
  onDone,
}: {
  pack: PackView;
  aiConfigured: boolean;
  max: number;
  onClose: () => void;
  onDone: (report: GenerateReport) => void;
}) {
  const [req, setReq] = useState<GenerateRequest>({ count: 10, topic: "", notes: "", kind: "mix" });
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    const t = setInterval(() => setTick((x) => x + 1), 2500);
    try {
      onDone(await adminApi.generate(pack.id, req));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      clearInterval(t);
      setBusy(false);
    }
  }

  return (
    <Modal title={`✨ Згенерувати чернетки для «${pack.title}»`} onClose={busy ? () => {} : onClose}>
      {!aiConfigured && (
        <div className="sticker-sm bg-tangerine px-3 py-2 text-sm font-bold text-ink">
          На сервері не задано ANTHROPIC_API_KEY — генерація, найімовірніше, не спрацює.
        </div>
      )}
      <p className="text-sm text-cream/75">
        Claude напише нові {pack.game === "bluff" ? "факти" : pack.game === "alias" ? "слова з підказками" : pack.game === "closer" ? "питання з відповіддю-числом" : pack.game === "wisdom" ? "приказки" : pack.game === "sing" ? "пісні з кострубатим перекладом" : "питання"} з урахуванням уже наявних. Усе додається як{" "}
        <b>чернетки</b> — перегляньте й схваліть.
        {(pack.game === "bluff" || pack.game === "quiz" || pack.game === "wagon" || pack.game === "closer") && " Для фактів обов'язково перевірте джерела в примітках."}
        {pack.game === "alias" && " Рівень складності можна вказати в побажаннях: «лише легкі слова»."}
        {pack.game === "wisdom" && " Перевірте, що приказки справжні й відомі — так жарти смішніші."}
        {pack.game === "sing" && " Перевірте назву, виконавця й рік, і чи всі у вашій компанії знають цю пісню."}
        {pack.adult && " Набір позначено 18+ — тон буде відповідним."}
      </p>
      <label className="flex flex-col gap-1">
        <span className="text-sm font-black">Кількість: {req.count}</span>
        <input type="range" min={1} max={max} value={req.count} onChange={(e) => setReq({ ...req, count: Number(e.target.value) })} />
      </label>
      {pack.game === "duel" && (
        <label className="flex flex-col gap-1">
          <span className="text-sm font-black">Тип питань</span>
          <select className="field" value={req.kind} onChange={(e) => setReq({ ...req, kind: e.target.value as GenerateRequest["kind"] })}>
            <option value="mix">Змішано (переважно дуелі)</option>
            <option value="duel">Лише дуелі</option>
            <option value="showdown">Лише фінальна битва</option>
          </select>
        </label>
      )}
      <label className="flex flex-col gap-1">
        <span className="text-sm font-black">Тема (необов'язково)</span>
        <input
          className="field"
          maxLength={200}
          placeholder={pack.game === "duel" ? "офіс, кохання, подорожі…" : pack.game === "alias" ? "кухня, спорт, емоції…" : pack.game === "wisdom" ? "праця, дружба, їжа…" : pack.game === "sing" ? "вісімдесяті, диско, український рок…" : "космос, їжа, історія України…"}
          value={req.topic}
          onChange={(e) => setReq({ ...req, topic: e.target.value })}
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-sm font-black">Побажання (необов'язково)</span>
        <textarea
          className="field min-h-20"
          maxLength={1000}
          placeholder="Наприклад: для компанії айтівців, більше абсурду, без політики"
          value={req.notes}
          onChange={(e) => setReq({ ...req, notes: e.target.value })}
        />
      </label>
      <ErrorBox error={error} />
      <div className="flex items-center justify-end gap-3">
        {busy && (
          <motion.span key={tick} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mr-auto text-sm font-bold text-cream/70">
            <span className="mr-2 inline-block animate-spin">✨</span>
            {LOADING[tick % LOADING.length]}
          </motion.span>
        )}
        <button className="btn-sm bg-night-3" onClick={onClose} disabled={busy}>
          Скасувати
        </button>
        <button className="btn-sm bg-grape text-cream" onClick={run} disabled={busy}>
          {busy ? "Генерую…" : "✨ Згенерувати"}
        </button>
      </div>
    </Modal>
  );
}
