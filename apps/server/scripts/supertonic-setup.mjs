// Встановлює Supertonic 3 (офлайн-озвучку, десять голосів) у DATA_DIR/supertonic.
// Запуск з кореня репозиторію: pnpm tts:supertonic
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";

const root = path.resolve(import.meta.dirname, "..");
const dir = process.env.SUPERTONIC_DIR ?? path.join(process.env.DATA_DIR ?? path.join(root, "data"), "supertonic");

// Модель — з офіційної сторінки Supertone, саме та версія, яку перевірено з грою
const MODEL = "https://huggingface.co/Supertone/supertonic-3/resolve/3cadd1ee6394adea1bd021217a0e650ede09a323";
const FILES = [
  ["LICENSE", 15007, "0d944a9110fed9a9602d60e0423a272903e7bd21ab060490774efc77c2275e9f"],
  ["onnx/tts.json", 8253, "42078d3aef1cd43ab43021f3c54f47d2d75ceb4e75f627f118890128b06a0d09"],
  ["onnx/unicode_indexer.json", 277676, "9bf7346e43883a81f8645c81224f786d43c5b57f3641f6e7671a7d6c493cb24f"],
  ["onnx/duration_predictor.onnx", 3700147, "c3eb91414d5ff8a7a239b7fe9e34e7e2bf8a8140d8375ffb14718b1c639325db"],
  ["onnx/text_encoder.onnx", 36416150, "c7befd5ea8c3119769e8a6c1486c4edc6a3bc8365c67621c881bbb774b9902ff"],
  ["onnx/vocoder.onnx", 101424195, "085de76dd8e8d5836d6ca66826601f615939218f90e519f70ee8a36ed2a4c4ba"],
  ["onnx/vector_estimator.onnx", 256534781, "883ac868ea0275ef0e991524dc64f16b3c0376efd7c320af6b53f5b780d7c61c"],
  ["voice_styles/M1.json", 291748, "e35604687f5d23694b8e91593a93eec0e4eca6c0b02bb8ed69139ab2ea6b0a5b"],
  ["voice_styles/M2.json", 292055, "b76cbf62bac707c710cf0ae5aba5e31eea1a6339a9734bfae33ab98499534a50"],
  ["voice_styles/M3.json", 290198, "ea1ac35ccb91b0d7ecad533a2fbd0eec10c91513d8951e3b25fbba99954e159b"],
  ["voice_styles/M4.json", 291522, "ca8eefad4fcd989c9379032ff3e50738adc547eeb5e221b82593a6d7b3bac303"],
  ["voice_styles/M5.json", 291469, "dd22b92740314321f8ae11c5e87f8dd60d060f15dd3a632b5adf77f471f77af2"],
  ["voice_styles/F1.json", 292046, "bbdec6ee00231c2c742ad05483df5334cab3b52fda3ba38e6a07059c4563dbc2"],
  ["voice_styles/F2.json", 292423, "7c722c6a72707b1a77f035d67f0d1351ba187738e06f7683e8c72b1df3477fc6"],
  ["voice_styles/F3.json", 290794, "12f6ef2573baa2defa1128069cb59f203e3ab67c92af77b42df8a0e3a2f7c6ab"],
  ["voice_styles/F4.json", 291808, "c2fa764c1225a76dfc3e2c73e8aa4f70d9ee48793860eb34c295fff01c2e032b"],
  ["voice_styles/F5.json", 291479, "45966e73316415626cf41a7d1c6f3b4c70dbc1ba2bee5c1978ef0ce33244fc8d"],
];
// Програма, що виконує модель. Беремо пакунки прямо з npm: у залежностях гри вони важили б 300 МБ у кожного
const ORT = [
  { name: "onnxruntime-common", version: "1.31.1", size: 72322, sha512: "F+nnYNiQtmNJ95V6R/isBJqiVpdANCrsMEg1OaF+Bkbl3GAtzWLR7Ng17Ld0QtYtYJyotOHPJzOQn1Y6PLZjpg==" },
  { name: "onnxruntime-node", version: "1.31.1", size: 115391311, sha512: "ijnSghbDHVWaQ2nDPmVccPlCHI8kH1Mx1aJ4a/qzRP16bBcVs4E3EqZQKZCkhWnbqN1tuQWxagimFtDpbPYYQw==" },
];

const target = `${process.platform}/${os.arch()}`;
if (!["win32/x64", "win32/arm64", "darwin/arm64", "linux/x64", "linux/arm64"].includes(target)) {
  console.error(`onnxruntime не має готової програми для ${target}`);
  process.exit(1);
}

process.on("unhandledRejection", (e) => {
  console.error(`\n❌ ${e.message}\n   Перевірте інтернет і запустіть ще раз — уже завантажене не качається вдруге.`);
  process.exit(1);
});

/** Пише поруч і перейменовує лише після звірки: обірване завантаження не зійде за готовий файл */
async function download(url, file, algo, want, size) {
  if (fs.existsSync(file) && fs.statSync(file).size === size) return console.log(`✓ вже є ${path.basename(file)}`);
  console.log(`⬇ ${path.basename(file)} (${(size / 1e6).toFixed(1)} МБ)`);
  const res = await fetch(url).catch((e) => {
    throw new Error(`не вдалося завантажити ${url}: ${e.cause?.message ?? e.message}`);
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} для ${url}`);
  const hash = createHash(algo);
  const tmp = `${file}.part`;
  const tap = new Transform({ transform: (c, _e, cb) => (hash.update(c), cb(null, c)) });
  await pipeline(Readable.fromWeb(res.body), tap, fs.createWriteStream(tmp));
  const got = hash.digest(algo === "sha512" ? "base64" : "hex");
  if (got !== want) {
    fs.rmSync(tmp);
    throw new Error(`файл ${path.basename(file)} завантажився пошкодженим`);
  }
  fs.renameSync(tmp, file);
}

for (const d of ["onnx", "voice_styles", "node_modules"]) fs.mkdirSync(path.join(dir, d), { recursive: true });
for (const [name, size, sha] of FILES) await download(`${MODEL}/${name}`, path.join(dir, name), "sha256", sha, size);

for (const p of ORT) {
  const to = path.join(dir, "node_modules", p.name);
  const mark = path.join(to, "package.json");
  if (fs.existsSync(mark) && JSON.parse(fs.readFileSync(mark, "utf8")).version === p.version) {
    console.log(`✓ вже є ${p.name}`);
    continue;
  }
  const file = path.join(dir, `${p.name}.tgz`);
  await download(`https://registry.npmjs.org/${p.name}/-/${p.name}-${p.version}.tgz`, file, "sha512", p.sha512, p.size);
  const tmp = path.join(dir, "unpack");
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp);
  // tar є в Linux, macOS і Windows 10+. Шляхи відносні: tar у Windows плутає «C:» з назвою комп'ютера
  execFileSync("tar", ["-xzf", path.basename(file), "-C", "unpack"], { cwd: dir, stdio: "inherit" });
  // Програми для інших систем не потрібні
  const bin = path.join(tmp, "package", "bin");
  for (const napi of fs.existsSync(bin) ? fs.readdirSync(bin) : [])
    for (const os_ of fs.readdirSync(path.join(bin, napi)))
      for (const arch of fs.readdirSync(path.join(bin, napi, os_))) if (`${os_}/${arch}` !== target) fs.rmSync(path.join(bin, napi, os_, arch), { recursive: true });
  fs.rmSync(to, { recursive: true, force: true });
  fs.renameSync(path.join(tmp, "package"), to);
  fs.rmSync(tmp, { recursive: true });
  fs.rmSync(file);
}
fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ private: true, description: "Supertonic 3 для «Рятівника вечірки»" }) + "\n");
console.log(`\n✅ Supertonic готовий: ${dir}\n   Перезапустіть сервер: у «Авто» ведучий заговорить новими голосами сам, а вибрати їх можна в меню «Голос» на ТВ.`);
