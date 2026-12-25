import { createSign, generateKeyPairSync, randomBytes, X509Certificate, type KeyObject } from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import tls from "node:tls";

/**
 * Захищена адреса для локальної мережі. Браузер дає мікрофон лише сторінкам https (або localhost),
 * тож поруч зі звичайним портом слухаємо ще один — із самопідписаним сертифікатом.
 * Телефон один раз попередить про нього; далі все те саме, що й на звичайному порту.
 */

// ---------- Маленький кодувальник DER: рівно стільки, скільки треба сертифікату ----------

function der(tag: number, ...parts: Buffer[]): Buffer {
  const body = Buffer.concat(parts);
  const n = body.length;
  const len = n < 128 ? [n] : n < 256 ? [0x81, n] : [0x82, n >> 8, n & 255];
  return Buffer.concat([Buffer.from([tag, ...len]), body]);
}
const seq = (...p: Buffer[]) => der(0x30, ...p);
const oid = (...bytes: number[]) => der(0x06, Buffer.from(bytes));
const ECDSA_SHA256 = seq(oid(0x2a, 0x86, 0x48, 0xce, 0x3d, 0x04, 0x03, 0x02));
const name = (cn: string) => seq(der(0x31, seq(oid(0x55, 0x04, 0x03), der(0x0c, Buffer.from(cn)))));
const time = (d: Date) => der(0x17, Buffer.from(d.toISOString().replace(/[-:T]/g, "").slice(2, 14) + "Z"));

export function selfSigned(hosts: string[], days = 390): { key: string; cert: string } {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" }) as { privateKey: KeyObject; publicKey: KeyObject };
  const alt = hosts.map((h) => (net.isIPv4(h) ? der(0x87, Buffer.from(h.split(".").map(Number))) : der(0x82, Buffer.from(h))));
  const serial = randomBytes(12);
  serial[0] = (serial[0] & 0x7f) | 1;
  const who = name("Рятівник вечірки");
  const tbs = seq(
    der(0xa0, der(0x02, Buffer.from([2]))),
    der(0x02, serial),
    ECDSA_SHA256,
    who,
    seq(time(new Date(Date.now() - 86_400_000)), time(new Date(Date.now() + days * 86_400_000))),
    who,
    publicKey.export({ type: "spki", format: "der" }) as Buffer,
    der(
      0xa3,
      seq(
        seq(oid(0x55, 0x1d, 0x11), der(0x04, seq(...alt))),
        // Призначення: сервер TLS — без цього iPhone сертифікат не приймає
        seq(oid(0x55, 0x1d, 0x25), der(0x04, seq(oid(0x2b, 0x06, 0x01, 0x05, 0x05, 0x07, 0x03, 0x01)))),
      ),
    ),
  );
  const sig = createSign("SHA256").update(tbs).sign(privateKey);
  const cert = seq(tbs, ECDSA_SHA256, der(0x03, Buffer.from([0]), sig));
  const pem = cert.toString("base64").replace(/(.{64})/g, "$1\n").trim();
  return { key: privateKey.export({ type: "pkcs8", format: "pem" }) as string, cert: `-----BEGIN CERTIFICATE-----\n${pem}\n-----END CERTIFICATE-----\n` };
}

/** Той самий сертифікат між запусками: телефон не питатиме знову */
function keep(dataDir: string, hosts: string[]) {
  const file = path.join(dataDir, "https.json");
  try {
    const saved = JSON.parse(fs.readFileSync(file, "utf8")) as { key: string; cert: string };
    const x = new X509Certificate(saved.cert);
    const fits = hosts.every((h) => (net.isIP(h) ? x.checkIP(h) : x.checkHost(h)));
    if (fits && Date.parse(x.validTo) > Date.now() + 7 * 86_400_000) return saved;
  } catch {
    /* ще нема або зіпсований — зробимо новий */
  }
  const made = selfSigned(hosts);
  try {
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(file, JSON.stringify(made), { mode: 0o600 });
  } catch {
    /* тека лише для читання — працюватиме до перезапуску */
  }
  return made;
}

/** Розшифровує й передає як є на звичайний порт. Повертає порт або null, якщо не вийшло */
export function listenSecure(port: number, target: number, dataDir: string, lan: string | null): Promise<number | null> {
  return new Promise((resolve) => {
    let server: tls.Server;
    try {
      server = tls.createServer(keep(dataDir, ["localhost", ...(lan ? [lan] : [])]), (sock) => {
        const up = net.connect(target, "127.0.0.1");
        const end = () => {
          sock.destroy();
          up.destroy();
        };
        sock.on("error", end).on("close", end);
        up.on("error", end).on("close", end);
        sock.pipe(up).pipe(sock);
      });
    } catch {
      return resolve(null);
    }
    server.on("tlsClientError", () => {});
    server.once("error", () => resolve(null));
    server.listen(port, () => {
      server.on("error", () => {});
      // Процес тримає основний сервер; сам по собі https-порт не має заважати завершенню
      server.unref();
      resolve(port);
    });
  });
}
