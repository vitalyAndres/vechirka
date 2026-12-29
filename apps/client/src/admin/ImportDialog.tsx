import { useState } from "react";
import { CONTENT_SPECS, type ImportReport, type ItemStatus, type PackView } from "@vechirka/shared";
import { adminApi } from "./api";
import { ErrorBox, Modal } from "./Modal";

const EXAMPLES: Record<string, string> = {
  bluff: `category,text,answer,accept,decoys,note
Тварини,Морські видри під час сну тримаються за ______.,лапки,лапи | руки,вуса | хвости | каміння,Britannica: Sea otter`,
  quiz: `category,text,answer,wrong,note
Географія,Яке місто — столиця Канади?,Оттава,Торонто | Монреаль | Ванкувер,
Україна,Яке природне озеро найбільше в Україні?,Ялпуг,Світязь | Синевир | Кагул,Ялпуг — 149 км²`,
  alias: `level,word,accept,clues,note
easy,парасолька,парасоля | зонтик,"Розкривається, коли небо хмурніє | Має спиці й ручку | Ховає від дощу",
hard,ностальгія,,"Почуття, коли гортаєш старі фото | Солодкий сум за минулим | Туга за давніми часами",`,
  closer: `category,text,answer,unit,note
Тіло людини,Скільки кісток у скелеті дорослої людини?,206,,У немовляти їх близько 300
Земля,Скільки відсотків поверхні Землі вкрито водою?,71,%,
Земля,Яка найнижча температура повітря на Землі?,"-89,2",°C,"Станція «Восток», 1983"`,
  wisdom: `start,ending,note
"Краще синиця в руці, ніж",журавель у небі,Краще мале, але певне
Тихіше їдеш —,далі будеш,`,
  sing: `lang,title,by,year,ok,who,tr,say1,say2,say3,kind,doc1,doc2,doc3
en,Yellow Submarine,The Beatles,1966,єллоу сабмарін,бітлз | бітли,Жовтий підводний човен,Один моряк розказав нам про своє життя,Під хвилями нам велося дуже непогано,Ми всі прописані в одному човні,,,,`,
  duel: `text,kind
Найгірша назва для кав'ярні,duel
Що {name} приховує в шафі,duel
Девіз цієї вечірки,showdown`,
};

export function ImportDialog({ pack, onClose, onDone }: { pack: PackView; onClose: () => void; onDone: (added: number) => void }) {
  const spec = CONTENT_SPECS[pack.game];
  const [csv, setCsv] = useState("");
  const [status, setStatus] = useState<ItemStatus>("draft");
  const [report, setReport] = useState<ImportReport | null>(null);
  const [checkedText, setCheckedText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(dryRun: boolean) {
    setBusy(true);
    setError(null);
    try {
      const r = await adminApi.importCsv(pack.id, csv, status, dryRun);
      if (dryRun) {
        setReport(r);
        setCheckedText(csv);
      } else onDone(r.added);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function pickFile(file: File | undefined) {
    if (!file) return;
    setCsv(await file.text());
    setReport(null);
  }

  const checked = report && checkedText === csv;

  return (
    <Modal title={`Імпорт CSV у «${pack.title}»`} onClose={onClose} wide>
      <div className="text-sm text-cream/75">
        Колонки: <code className="rounded bg-night-3 px-1 text-sun">{spec.csvColumns.join(", ")}</code>. Перший рядок із назвами колонок —
        необов'язковий. Роздільник — кома або крапка з комою; списки — через «|». Дублікати пропускаються.
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer font-bold text-sky">Приклад</summary>
        <pre className="mt-2 overflow-x-auto rounded-xl bg-night-3 p-3 text-xs">{EXAMPLES[pack.game]}</pre>
      </details>
      <label className="btn-sm w-fit cursor-pointer bg-night-3">
        📂 Вибрати файл .csv
        <input type="file" accept=".csv,text/csv,text/plain" className="sr-only" onChange={(e) => pickFile(e.target.files?.[0])} />
      </label>
      <textarea
        className="field min-h-48 font-mono text-sm"
        placeholder="…або вставте вміст CSV сюди"
        value={csv}
        onChange={(e) => setCsv(e.target.value)}
      />
      <label className="flex items-center gap-3 text-sm font-black">
        Додати як
        <select className="field w-auto" value={status} onChange={(e) => setStatus(e.target.value as ItemStatus)}>
          <option value="draft">📝 Чернетки (перегляну пізніше)</option>
          <option value="approved">✅ Схвалені (одразу в гру)</option>
        </select>
      </label>
      {checked && (
        <div className="sticker-sm flex flex-col gap-1 bg-night-3 px-4 py-3 text-sm">
          <div className="font-black">
            ✅ Готово до імпорту: {report.added} · ♻️ дублікатів: {report.duplicates} · ⚠️ з помилками: {report.errors.length}
          </div>
          {report.errors.slice(0, 15).map((e) => (
            <div key={e.line} className="text-buoy">
              Рядок {e.line}: {e.error}
            </div>
          ))}
          {report.errors.length > 15 && <div className="text-cream/60">…і ще {report.errors.length - 15}</div>}
        </div>
      )}
      <ErrorBox error={error} />
      <div className="flex justify-end gap-3">
        <button className="btn-sm bg-night-3" disabled={!csv.trim() || busy} onClick={() => run(true)}>
          🔍 Перевірити
        </button>
        <button className="btn-sm bg-sun text-ink" disabled={!checked || !report.added || busy} onClick={() => run(false)}>
          📥 Імпортувати {checked ? report.added : ""}
        </button>
      </div>
    </Modal>
  );
}
