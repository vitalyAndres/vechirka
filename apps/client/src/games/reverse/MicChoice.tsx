import { useEffect, useState } from "react";
import type { RevDevice } from "@vechirka/shared";
import { carryUrl } from "../../lib/carry";
import { serverUrl } from "../../lib/colyseus";
import type { PlayerView } from "../../lib/types";
import { askMic, micAllowed } from "./mic";

const IOS = /iPhone|iPad/.test(navigator.userAgent);

interface Props {
  g: { phones: string[]; tv: "unknown" | "ok" | "no" };
  priv: { device: RevDevice | null };
  me: PlayerView;
  code: string;
  send: (a: { type: "mic"; ok: boolean } | { type: "device"; device: RevDevice }) => void;
  /** Одразу показати, як увімкнути */
  open?: boolean;
  /** Префікс класів гри: rv-btn, rv-s, rv-help */
  css?: string;
}

/** На що писати: мікрофон екрана чи власний телефон */
export function MicChoice({ g, me, code, priv, send, open, css = "rv" }: Props) {
  const [asked, setAsked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [denied, setDenied] = useState(false);
  const port = useSecurePort();
  const ready = g.phones.includes(me.id);
  if (micAllowed()) {
    if (ready && g.tv === "ok")
      return (
        <div className="grid w-full grid-cols-2 gap-2">
          {(["phone", "tv"] as const).map((d) => (
            <button key={d} className={`${css}-btn`} data-kind="soft" data-on={priv.device === d ? true : undefined} onClick={() => send({ type: "device", device: d })}>
              {d === "phone" ? "Мій телефон" : "Мікрофон екрана"}
            </button>
          ))}
        </div>
      );
    if (ready) return <p className={`${css}-s font-bold`}>Мікрофон телефона готовий</p>;
    return (
      <>
        <button
          className={`${css}-btn`}
          data-kind={g.tv === "ok" ? "soft" : "go"}
          data-testid="rev-mic"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const ok = await askMic();
            setBusy(false);
            setDenied(!ok);
            send({ type: "mic", ok });
          }}
        >
          Писати на свій телефон
        </button>
        {denied && <p className={`${css}-s`}>Браузер не дає мікрофон. Дозволь його в налаштуваннях сайту й натисни ще раз.</p>}
      </>
    );
  }
  if (!port) return g.tv === "ok" ? <p className={`${css}-s font-bold`}>Говоритимеш у мікрофон біля екрана</p> : null;
  if (!asked && !open)
    return (
      <>
        {g.tv === "ok" && <p className={`${css}-s font-bold`}>Говоритимеш у мікрофон біля екрана</p>}
        <button className="text-[15px] font-bold underline underline-offset-4" onClick={() => setAsked(true)}>
          Хочу писати на свій телефон
        </button>
      </>
    );
  return (
    <div className={`${css}-help flex w-full flex-col gap-2 rounded-xl bg-[#fff6e0] p-3 text-left text-[#221611]`}>
      <p className={`${css}-s`}>
        Мікрофон працює лише на захищеній сторінці. Браузер попередить про сертифікат, бо це ваш власний комп'ютер. Натисни {IOS ? <><b>«Показати подробиці»</b>, далі <b>«відвідати цей веб-сайт»</b></> : <><b>«Додатково»</b>, далі <b>«Перейти на сайт»</b></>}. Гра не перерветься.
      </p>
      <a className={`${css}-btn`} data-kind="go" data-testid="rev-secure" href={carryUrl(port, code, me.name)}>
        Перейти й писати
      </a>
    </div>
  );
}

let portCache: number | null | undefined;
export function useSecurePort() {
  const [port, setPort] = useState<number | null>(portCache ?? null);
  useEffect(() => {
    if (portCache !== undefined || location.protocol === "https:") return;
    fetch(`${serverUrl()}/join-info`)
      .then((r) => r.json())
      .then((d: { securePort?: number | null }) => setPort((portCache = d.securePort ?? null)))
      .catch(() => {});
  }, []);
  return port;
}
