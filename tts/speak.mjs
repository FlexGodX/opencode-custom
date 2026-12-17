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

import { loadTextToSpeech, loadVoiceStyle, writeWavFile, chunkText } from "./helper.js";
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
    rate: Number(process.env.NERV_TTS_RATE) || 1.0,
    controlFile: "",
  };
  const positional = [];
  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--play") args.play = true;
    else if (arg === "--voice") args.voice = argv[++i] || args.voice;
    else if (arg === "--lang") args.lang = argv[++i] || args.lang;
    else if (arg === "--speed") args.speed = Number(argv[++i]) || args.speed;
    else if (arg === "--steps") args.steps = Number(argv[++i]) || args.steps;
    else if (arg === "--rate") args.rate = Number(argv[++i]) || args.rate;
    else if (arg === "--control-file") args.controlFile = argv[++i] || "";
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

function speechChunks(text, maxLen = 180) {
  const chunks = [];
  for (const raw of chunkText(text, maxLen)) {
    const s = raw.trim();
    if (!s) continue;
    if (s.length <= maxLen) {
      chunks.push(s);
      continue;
    }
    let cur = "";
    for (const word of s.split(/\s+/)) {
      if (cur && (cur + " " + word).length > maxLen) {
        chunks.push(cur);
        cur = word;
      } else {
        cur = cur ? cur + " " + word : word;
      }
    }
    if (cur) chunks.push(cur);
  }
  return chunks.length ? chunks : [text];
}

let currentPlayer = null;
let currentPlayerNative = false;
let currentRate = 1.0;
let paused = false;
let controlOffset = 0;
const tempFiles = new Set();
const PLAYER_BIN = process.env.NERV_TTS_PLAYER || path.join(__dirname, "nerv-player");
const clampRate = (r) => Math.max(0.5, Math.min(2.0, Number.isFinite(r) ? r : 1.0));

function writePlayer(cmd) {
  if (!currentPlayer) return;
  if (currentPlayerNative) {
    try { currentPlayer.stdin.write(cmd); } catch (e) {}
  } else if (cmd === "pause\n" || cmd === "resume\n") {
    try { process.kill(currentPlayer.pid, cmd === "pause\n" ? "SIGSTOP" : "SIGCONT"); } catch (e) {}
  }
}

function applyControlLine(raw) {
  const line = raw.trim();
  if (!line) return;
  if (line === "pause") {
    paused = true;
    writePlayer("pause\n");
  } else if (line === "resume") {
    paused = false;
    writePlayer("resume\n");
  } else if (line.startsWith("rate ")) {
    const r = parseFloat(line.slice(5));
    if (Number.isFinite(r)) {
      currentRate = clampRate(r);
      writePlayer("rate " + currentRate + "\n");
    }
  } else if (line === "stop") {
    stopEverything();
  }
}

function pollControl(controlFile) {
  try {
    const st = fs.statSync(controlFile);
    if (st.size < controlOffset) controlOffset = 0;
    if (st.size > controlOffset) {
      const fd = fs.openSync(controlFile, "r");
      const buf = Buffer.alloc(st.size - controlOffset);
      fs.readSync(fd, buf, 0, buf.length, controlOffset);
      fs.closeSync(fd);
      controlOffset = st.size;
      for (const line of buf.toString("utf8").split("\n")) applyControlLine(line);
    }
  } catch (e) {}
}

function stopEverything() {
  if (currentPlayer) {
    writePlayer("stop\n");
    try { currentPlayer.kill("SIGTERM"); } catch (e) {}
  }
  for (const f of tempFiles) {
    try { fs.unlinkSync(f); } catch (e) {}
  }
  process.exit(0);
}

function playFile(file) {
  return new Promise((resolve, reject) => {
    const native = process.platform === "darwin" && fs.existsSync(PLAYER_BIN);
    const player = native
      ? spawn(PLAYER_BIN, [file, String(currentRate)], { stdio: ["pipe", "ignore", "ignore"] })
      : spawn("/usr/bin/afplay", ["-r", String(currentRate), file], { stdio: "ignore" });
    currentPlayer = player;
    currentPlayerNative = native;
    if (native) {
      player.stdin.on("error", () => {});
      if (paused) writePlayer("pause\n");
    }
    player.once("error", reject);
    player.once("exit", (code) => {
      if (currentPlayer === player) {
        currentPlayer = null;
        currentPlayerNative = false;
      }
      if (code === 0 || code === null) resolve();
      else reject(new Error((native ? "nerv-player" : "afplay") + " exited with code " + code));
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
  currentRate = clampRate(args.rate);
  if (args.controlFile) {
    try { fs.writeFileSync(args.controlFile, ""); } catch (e) {}
    setInterval(() => pollControl(args.controlFile), 80).unref();
  }

  process.once("SIGTERM", stopEverything);
  process.once("SIGINT", stopEverything);

  process.stdout.write(JSON.stringify({ state: "loading" }) + "\n");
  const tts = await loadTextToSpeech(onnxDir, false);
  const style = loadVoiceStyle([voicePath], false);

  if (args.play && !args.out) {
    // Stream chunk by chunk: first audio starts after one short sentence instead
    // of waiting for the whole answer to be synthesized.
    const chunks = speechChunks(text, 180);
    process.stdout.write(JSON.stringify({ state: "synthesizing", lang, voice, chunks: chunks.length }) + "\n");
    let next = tts.call(chunks[0], lang, style, args.steps, args.speed);
    let totalDur = 0;
    for (let i = 0; i < chunks.length; i++) {
      const res = await next;
      const file = path.join(os.tmpdir(), "nerv-tts-" + process.pid + "-" + i + ".wav");
      writeWavFile(file, res.wav, tts.sampleRate);
      tempFiles.add(file);
      if (i + 1 < chunks.length) next = tts.call(chunks[i + 1], lang, style, args.steps, args.speed);
      process.stdout.write(JSON.stringify({ state: "playing", chunk: i, chunks: chunks.length, out: file, duration: res.duration[0] }) + "\n");
      await playFile(file);
      try { fs.unlinkSync(file); } catch (e) {}
      tempFiles.delete(file);
      totalDur += res.duration[0];
    }
    process.stdout.write(JSON.stringify({ state: "done", duration: totalDur, lang, voice }) + "\n");
    return;
  }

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
