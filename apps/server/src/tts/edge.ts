import { randomBytes, randomUUID } from "node:crypto";
import WebSocket from "ws";
import { edgeTokenV2 } from "./edgeToken.ts";

/**
 * Нейронні голоси Microsoft Edge («Читати вголос»): безкоштовно, без ключа, потрібен інтернет.
 * Той самий сервіс, яким користується браузер Edge, — тож голоси Остап і Поліна звучать
 * з будь-якого браузера на ТВ. Протокол неофіційний (як у бібліотеці edge-tts); якщо Microsoft
 * його змінить — гра просто перейде на інший рушій.
 */

const TRUSTED_CLIENT_TOKEN = "6A5AA1D4EAFF4E9FB37E23D68491D6F4";
const CHROMIUM_FULL_VERSION = "143.0.3650.75";
const CHROMIUM_MAJOR = CHROMIUM_FULL_VERSION.split(".")[0];
const WSS_URL = "wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1";
/** Різниця між нашим годинником і годинником Microsoft (токен прив'язано до часу) */
let clockSkewSec = 0;

export const EDGE_VOICES = [
  { id: "uk-UA-OstapNeural", name: "Остап" },
  { id: "uk-UA-PolinaNeural", name: "Поліна" },
];

/** Англійські голоси для рядків англійською («Ду ю сінг інгліш?»): у налаштуваннях їх не показуємо */
export const EDGE_ENGLISH = ["en-GB-RyanNeural", "en-GB-SoniaNeural"];

/** Рядок для токена: час у тіках Windows (з кроком 5 хв) і клієнтський токен */
export function secMsGecInput(nowSec = Date.now() / 1000 + clockSkewSec) {
  let ticks = Math.floor(nowSec) + 11644473600;
  ticks -= ticks % 300;
  return `${BigInt(ticks) * 10_000_000n}${TRUSTED_CLIENT_TOKEN}`;
}

/** Токен Sec-MS-GEC (друга версія, як у edge-tts 7.4; перша з кінця 2026 дає 403) */
export function secMsGec(nowSec?: number) {
  return edgeTokenV2(secMsGecInput(nowSec));
}

function stamp() {
  return new Date().toUTCString().replace("GMT", "GMT+0000 (Coordinated Universal Time)");
}

function escapeXml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/'/g, "&apos;").replace(/"/g, "&quot;");
}

/** Повна назва голосу для SSML: uk-UA-OstapNeural → Microsoft Server Speech Text to Speech Voice (uk-UA, OstapNeural) */
export function longVoiceName(id: string) {
  const m = /^([a-z]{2}-[A-Z]{2})-(.+)$/.exec(id);
  return m ? `Microsoft Server Speech Text to Speech Voice (${m[1]}, ${m[2]})` : id;
}

/** Скільки герц у кожного голосу дає подвоєння висоти: жіночі вищі, тож і крок більший */
const pitchStep = (voice: string) => (/Polina|Sonia/.test(voice) ? 150 : 85);

/** SSML-повідомлення; rate — множник швидкості (1 — звичайна), pitch — множник висоти */
export function ssmlMessage(text: string, voice: string, rate: number, pitch: number, requestId = randomUUID().replace(/-/g, "")) {
  const r = Math.round((rate - 1) * 100);
  const p = Math.round((pitch - 1) * pitchStep(voice));
  const ssml =
    `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-US'>` +
    `<voice name='${longVoiceName(voice)}'><prosody pitch='${p >= 0 ? "+" : ""}${p}Hz' rate='${r >= 0 ? "+" : ""}${r}%' volume='+0%'>` +
    `${escapeXml(text)}</prosody></voice></speak>`;
  return `X-RequestId:${requestId}\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:${stamp()}Z\r\nPath:ssml\r\n\r\n${ssml}`;
}

/** Аудіо з бінарного повідомлення: 2 байти — довжина заголовка, далі заголовок і mp3 */
export function audioFromFrame(frame: Buffer): Buffer | null {
  if (frame.length < 2) return null;
  const headerLen = frame.readUInt16BE(0);
  const header = frame.subarray(2, 2 + headerLen).toString("utf8");
  if (!header.includes("Path:audio")) return null;
  return frame.subarray(2 + headerLen);
}

function once(text: string, voice: string, rate: number, pitch: number, timeoutMs: number): Promise<Buffer> {
  const url = `${WSS_URL}?TrustedClientToken=${TRUSTED_CLIENT_TOKEN}&Sec-MS-GEC=${secMsGec()}&Sec-MS-GEC-Version=2-${CHROMIUM_FULL_VERSION}&ConnectionId=${randomUUID().replace(/-/g, "")}`;
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url, {
      headers: {
        "User-Agent": `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROMIUM_MAJOR}.0.0.0 Safari/537.36 Edg/${CHROMIUM_MAJOR}.0.0.0`,
        "Accept-Encoding": "gzip, deflate, br, zstd",
        "Accept-Language": "en-US,en;q=0.9",
        Pragma: "no-cache",
        "Cache-Control": "no-cache",
        Origin: "chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold",
        Cookie: `muid=${randomBytes(16).toString("hex").toUpperCase()};`,
      },
    });
    const parts: Buffer[] = [];
    const timer = setTimeout(() => {
      ws.terminate();
      reject(new Error("edge: таймаут"));
    }, timeoutMs);
    const done = (err?: Error) => {
      clearTimeout(timer);
      ws.removeAllListeners();
      ws.on("error", () => {});
      ws.close();
      if (err) reject(err);
      else if (!parts.length) reject(new Error("edge: порожня відповідь"));
      else resolve(Buffer.concat(parts));
    };
    ws.on("unexpected-response", (_req, res) => {
      // 403 — найчастіше годинник: беремо час сервера Microsoft і пробуємо ще раз
      const date = res.headers.date ? Date.parse(res.headers.date) : NaN;
      if (res.statusCode === 403 && Number.isFinite(date)) clockSkewSec = (date - Date.now()) / 1000;
      done(Object.assign(new Error(`edge: HTTP ${res.statusCode}`), { status: res.statusCode }));
    });
    ws.on("error", (e) => done(e));
    ws.on("open", () => {
      ws.send(
        `X-Timestamp:${stamp()}\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n` +
          `{"context":{"synthesis":{"audio":{"metadataoptions":{"sentenceBoundaryEnabled":"false","wordBoundaryEnabled":"false"},"outputFormat":"audio-24khz-48kbitrate-mono-mp3"}}}}\r\n`,
      );
      ws.send(ssmlMessage(text, voice, rate, pitch));
    });
    ws.on("message", (data, isBinary) => {
      const buf = Buffer.isBuffer(data) ? data : Buffer.from(data as ArrayBuffer);
      if (isBinary) {
        const audio = audioFromFrame(buf);
        if (audio?.length) parts.push(audio);
      } else if (buf.toString("utf8").includes("Path:turn.end")) done();
    });
  });
}

/** Edge інколи задумується на десять секунд. Не відповів за стільки — питаємо вдруге й беремо того, хто встиг, мс */
const HEDGE_MS = 2500;

/** mp3 (24 кГц) для тексту. Після помилки чи затримки — ще одна спроба (після 403 — вже з поправленим годинником) */
export function edgeSpeak(text: string, voice: string, rate = 1, pitch = 1, timeoutMs = 12_000): Promise<Buffer> {
  return hedge(() => once(text, voice, rate, pitch, timeoutMs), HEDGE_MS);
}

/** Запускає роботу; якщо вона впала або не вклалася в delay — запускає ще раз. Перемагає перша вдала */
export function hedge<T>(work: () => Promise<T>, delay: number): Promise<T> {
  return new Promise((resolve, reject) => {
    let started = 0;
    let failed = 0;
    const run = () => {
      if (started >= 2) return;
      started++;
      work().then(
        (v) => {
          clearTimeout(timer);
          resolve(v);
        },
        (e) => {
          failed++;
          if (started < 2) {
            clearTimeout(timer);
            run();
          } else if (failed === 2) reject(e);
        },
      );
    };
    const timer = setTimeout(run, delay);
    run();
  });
}
