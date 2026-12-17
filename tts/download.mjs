// Download the Supertonic 3 model files (ONNX + voice styles) from the pinned
// Hugging Face snapshot into an assets directory.
//   node download.mjs [--assets ./assets]
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";

export const MODEL_REVISION = "aafc6e32416a594460b32413efc49d7fe4ce6d46";
export const MODEL_BASE = `https://huggingface.co/supertone-oss-archive/supertonic-3/resolve/${MODEL_REVISION}/`;
export const MODEL_FILES = [
  "onnx/duration_predictor.onnx",
  "onnx/text_encoder.onnx",
  "onnx/vector_estimator.onnx",
  "onnx/vocoder.onnx",
  "onnx/tts.json",
  "onnx/unicode_indexer.json",
  ...["F1", "F2", "F3", "F4", "F5", "M1", "M2", "M3", "M4", "M5"].map((v) => `voice_styles/${v}.json`),
];

export function missingModelFiles(assets) {
  return MODEL_FILES.filter((f) => {
    const p = path.join(assets, f);
    return !fs.existsSync(p) || fs.statSync(p).size === 0;
  });
}

export function installCustomVoices(assets) {
  const src = path.join(path.dirname(fileURLToPath(import.meta.url)), "voices");
  if (!fs.existsSync(src)) return;
  const dst = path.join(assets, "voice_styles");
  fs.mkdirSync(dst, { recursive: true });
  for (const name of fs.readdirSync(src)) {
    if (name.endsWith(".json")) fs.copyFileSync(path.join(src, name), path.join(dst, name));
  }
}

export async function ensureModel(assets, { log = () => {} } = {}) {
  installCustomVoices(assets);
  const missing = missingModelFiles(assets);
  if (!missing.length) return false;
  log(`downloading Supertonic 3 model (${missing.length} files, ~400 MB)...`);
  for (const name of missing) {
    const dst = path.join(assets, name);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    const res = await fetch(MODEL_BASE + name, { headers: { "User-Agent": "local-tts/supertonic3" } });
    if (!res.ok || !res.body) throw new Error(`download failed for ${name}: HTTP ${res.status}`);
    const tmp = dst + ".part";
    await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(tmp));
    fs.renameSync(tmp, dst);
    log(`${name} (${Math.round(fs.statSync(dst).size / 1024)} KB)`);
  }
  return true;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const idx = process.argv.indexOf("--assets");
  const assets = idx > 0 && process.argv[idx + 1] ? path.resolve(process.argv[idx + 1]) : path.join(path.dirname(fileURLToPath(import.meta.url)), "assets");
  ensureModel(assets, { log: (line) => process.stdout.write("tts    " + line + "\n") }).catch((err) => {
    process.stderr.write("download failed: " + (err && err.message ? err.message : err) + "\n");
    process.exit(1);
  });
}
