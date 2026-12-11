// Встановлює Piper (офлайн-озвучку) і український голос у DATA_DIR/piper.
// Запуск з кореня репозиторію: pnpm tts:piper
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";

const root = path.resolve(import.meta.dirname, "..");
const dir = process.env.PIPER_DIR ?? path.join(process.env.DATA_DIR ?? path.join(root, "data"), "piper");
const RELEASE = "https://github.com/rhasspy/piper/releases/download/2023.11.14-2";
const VOICE = "https://huggingface.co/rhasspy/piper-voices/resolve/main/uk/uk_UA/ukrainian_tts/medium/uk_UA-ukrainian_tts-medium.onnx";

const arch = os.arch();
const asset = {
  linux: arch === "arm64" ? "piper_linux_aarch64.tar.gz" : "piper_linux_x86_64.tar.gz",
  darwin: arch === "arm64" ? "piper_macos_aarch64.tar.gz" : "piper_macos_x64.tar.gz",
  win32: "piper_windows_amd64.zip",
}[process.platform];
if (!asset) {
  console.error(`Piper не має готової програми для ${process.platform}/${arch}`);
  process.exit(1);
}

async function download(url, file) {
  if (fs.existsSync(file) && fs.statSync(file).size > 0) return console.log(`✓ вже є ${path.basename(file)}`);
  console.log(`⬇ ${url}`);
  const res = await fetch(url).catch((e) => {
    throw new Error(`не вдалося завантажити ${url}: ${e.cause?.message ?? e.message}`);
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} для ${url}`);
  fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
}

process.on("unhandledRejection", (e) => {
  console.error(`\n❌ ${e.message}\n   Перевірте інтернет і запустіть ще раз — уже завантажене не качається вдруге.`);
  process.exit(1);
});

fs.mkdirSync(path.join(dir, "voices"), { recursive: true });
const bin = path.join(dir, "piper", process.platform === "win32" ? "piper.exe" : "piper");
if (!fs.existsSync(bin)) {
  const archive = path.join(dir, asset);
  await download(`${RELEASE}/${asset}`, archive);
  // tar є в Linux, macOS і Windows 10+ (уміє й zip)
  execFileSync("tar", ["-xf", archive, "-C", dir], { stdio: "inherit" });
  fs.rmSync(archive);
}
const model = path.join(dir, "voices", path.basename(VOICE));
await download(VOICE, model);
await download(`${VOICE}.json`, `${model}.json`);
console.log(`\n✅ Piper готовий: ${dir}\n   Перезапустіть сервер і виберіть «Piper» у меню «Голос» на ТВ.`);
