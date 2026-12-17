// Local Supertonic 3 speech synthesis.
// Reads plain text from --text/positional args or stdin, writes a WAV, and
// (with --play) plays it through macOS afplay.
//   node speak.mjs --play "Привет!"
//   echo "Hello" | node speak.mjs --out hello.wav
// Options: [--voice M1] [--lang auto] [--speed 1.05] [--steps 8] [--out file.wav]
//          [--assets dir] [--no-download] [--voices]
// Env: NERV_TTS_VOICE, NERV_TTS_LANG, NERV_TTS_SPEED, NERV_TTS_STEPS, NERV_TTS_ASSETS
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

import { loadTextToSpeech, loadVoiceStyle, writeWavFile } from "./helper.js";
import { ensureModel, missingModelFiles } from "./download.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const VOICE_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

function parseArgs(argv) {
  const args = {
    play: false,
    voice: process.env.NERV_TTS_VOICE || "M1",
    lang: process.env.NERV_TTS_LANG || "auto",
    speed: Number(process.env.NERV_TTS_SPEED) || 1.05,
    steps: Number(process.env.NERV_TTS_STEPS) || 8,
    out: "",
    assets: process.env.NERV_TTS_ASSETS || path.join(__dirname, "assets"),
    text: "",
    download: true,
    voices: false,
  };
  const positional = [];
  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--play") args.play = true;
    else if (arg === "--voice") args.voice = argv[++i] || args.voice;
    else if (arg === "--lang") args.lang = argv[++i] || args.lang;
    else if (arg === "--speed") args.speed = Number(argv[++i]) || args.speed;
    else if (arg === "--steps") args.steps = Number(argv[++i]) || args.steps;
    else if (arg === "--out") args.out = argv[++i] || "";
    else if (arg === "--assets") args.assets = path.resolve(argv[++i] || args.assets);
    else if (arg === "--text") args.text = argv[++i] || "";
    else if (arg === "--no-download") args.download = false;
    else if (arg === "--voices") args.voices = true;
    else if (!arg.startsWith("--")) positional.push(arg);
    else throw new Error("unknown option: " + arg);
  }
  if (!args.text && positional.length) args.text = positional.join(" ");
  return args;
}

function readStdin() {
  return new Promise((resolve, reject) => {
    let data = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => (data += chunk));
    process.stdin.on("end", () => resolve(data));
    process.stdin.on("error", reject);
  });
}

function cleanText(text) {
  return String(text || "")
    .replace(/\u00a0/g, " ")
    .replace(/[\u200b-\u200d\ufeff]/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function detectLang(text) {
  const cyr = (text.match(/[А-Яа-яЁё]/g) || []).length;
  const lat = (text.match(/[A-Za-z]/g) || []).length;
  if (cyr === 0 && lat === 0) return "en";
  return cyr >= lat * 0.35 ? "ru" : "en";
}

function availableVoices(assets) {
  const dir = path.join(assets, "voice_styles");
  try {
    return fs.readdirSync(dir)
      .filter((f) => f.endsWith(".json") && VOICE_RE.test(f.slice(0, -5)))
      .map((f) => f.slice(0, -5))
      .sort();
  } catch (e) {
    return [];
  }
}

function playFile(file) {
  return new Promise((resolve, reject) => {
    const player = spawn("/usr/bin/afplay", [file], { stdio: "ignore" });
    const stop = () => {
      try { player.kill("SIGTERM"); } catch (e) {}
      process.exit(0);
    };
    process.once("SIGTERM", stop);
    process.once("SIGINT", stop);
    player.once("error", reject);
    player.once("exit", (code) => {
      if (code === 0 || code === null) resolve();
      else reject(new Error("afplay exited with code " + code));
    });
  });
}

async function main() {
  const args = parseArgs(process.argv);
  const assets = args.assets;

  if (args.voices) {
    const voices = availableVoices(assets);
    const def = VOICE_RE.test(args.voice) && voices.includes(args.voice) ? args.voice : voices.includes("M1") ? "M1" : voices[0] || "M1";
    process.stdout.write(JSON.stringify({ voices, default: def }) + "\n");
    return;
  }

  const rawText = args.text || (await readStdin());
  const text = cleanText(rawText);
  if (!text) {
    process.stderr.write("nerv-tts: empty text\n");
    process.exit(2);
  }

  if (missingModelFiles(assets).length) {
    if (!args.download) {
      process.stderr.write("nerv-tts: model assets missing in " + assets + " (run node download.mjs)\n");
      process.exit(3);
    }
    await ensureModel(assets, { log: (line) => process.stderr.write("nerv-tts: " + line + "\n") });
  }

  const lang = args.lang === "auto" ? detectLang(text) : args.lang;
  const voices = availableVoices(assets);
  const voice = VOICE_RE.test(args.voice) && voices.includes(args.voice) ? args.voice : voices.includes("M1") ? "M1" : voices[0];
  if (!voice) {
    process.stderr.write("nerv-tts: no voice styles found in " + assets + "\n");
    process.exit(3);
  }
  const onnxDir = path.join(assets, "onnx");
  const voicePath = path.join(assets, "voice_styles", voice + ".json");

  process.stdout.write(JSON.stringify({ state: "loading" }) + "\n");
  const tts = await loadTextToSpeech(onnxDir, false);
  const style = loadVoiceStyle([voicePath], false);

  process.stdout.write(JSON.stringify({ state: "synthesizing", lang, voice }) + "\n");
  const start = Date.now();
  const { wav, duration } = await tts.call(text, lang, style, args.steps, args.speed);
  const synthMs = Date.now() - start;

  const out = args.out || path.join(os.tmpdir(), "nerv-tts-" + process.pid + ".wav");
  writeWavFile(out, wav, tts.sampleRate);
  process.stdout.write(JSON.stringify({ state: "ready", out, synthMs, duration: duration[0], lang, voice }) + "\n");

  if (!args.play) return;
  process.stdout.write(JSON.stringify({ state: "playing", out }) + "\n");
  await playFile(out);
  if (!args.out) {
    try { fs.unlinkSync(out); } catch (e) {}
  }
}

main().catch((err) => {
  process.stderr.write("nerv-tts: " + (err && err.stack ? err.stack : err) + "\n");
  process.exit(1);
});
