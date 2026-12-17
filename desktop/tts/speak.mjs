// Local Supertonic 3 speech synthesis. Reads plain text from stdin, writes a
// WAV, and (with --play) plays it through macOS afplay.
//   node speak.mjs --play [--voice M1] [--lang auto] [--speed 1.05] [--steps 8]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

import { loadTextToSpeech, loadVoiceStyle, writeWavFile } from "./helper.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function parseArgs(argv) {
  const args = { play: false, voice: "M1", lang: "auto", speed: 1.05, steps: 8, out: "" };
  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--play") args.play = true;
    else if (arg === "--voice") args.voice = argv[++i] || args.voice;
    else if (arg === "--lang") args.lang = argv[++i] || args.lang;
    else if (arg === "--speed") args.speed = Number(argv[++i]) || args.speed;
    else if (arg === "--steps") args.steps = Number(argv[++i]) || args.steps;
    else if (arg === "--out") args.out = argv[++i] || "";
  }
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

function detectLang(text) {
  const cyr = (text.match(/[А-Яа-яЁё]/g) || []).length;
  const lat = (text.match(/[A-Za-z]/g) || []).length;
  if (cyr === 0 && lat === 0) return "en";
  return cyr >= lat * 0.35 ? "ru" : "en";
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
  const text = cleanText(await readStdin());
  if (!text) {
    process.stderr.write("nerv-tts: empty text\n");
    process.exit(2);
  }
  const lang = args.lang === "auto" ? detectLang(text) : args.lang;
  const voice = /^[FM][1-5]$/.test(args.voice) ? args.voice : "M1";
  const assets = path.join(__dirname, "assets");
  const onnxDir = path.join(assets, "onnx");
  const voicePath = path.join(assets, "voice_styles", voice + ".json");
  if (!fs.existsSync(path.join(onnxDir, "vocoder.onnx")) || !fs.existsSync(voicePath)) {
    process.stderr.write("nerv-tts: model assets missing; run desktop/install.py\n");
    process.exit(3);
  }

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
