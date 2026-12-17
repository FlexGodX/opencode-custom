// Localhost HTTP service for Supertonic 3 TTS. Reusable from any app:
//   POST /speak  { text, voice?, lang?, speed?, steps?, rate?, wait? }
//   POST /pause  pause current playback
//   POST /resume resume current playback
//   POST /rate   { rate: 0.5..2.0 } change playback speed live
//   POST /stop   stops current playback/synthesis
//   GET  /status { ok, playing, paused, state, rate, voice, ... }
//   GET  /voices { voices, default }
// The model is not kept in memory: each /speak spawns speak.mjs, which loads
// (~0.4 s), synthesizes and plays via nerv-player/afplay, so idle RAM is only
// this process.
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HOST = process.env.NERV_TTS_HOST || "127.0.0.1";
const PORT = Number(process.env.NERV_TTS_PORT || 47831);
const VOICE_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const ASSETS = process.env.NERV_TTS_ASSETS ? path.resolve(process.env.NERV_TTS_ASSETS) : path.join(__dirname, "assets");
const DEFAULT_VOICE = VOICE_RE.test(process.env.NERV_TTS_VOICE || "") ? process.env.NERV_TTS_VOICE : "M1";
const MAX_BODY = 2 * 1024 * 1024;

function voiceFile(name) {
  return path.join(ASSETS, "voice_styles", name + ".json");
}

let current = null; // { child, res, stderr, stdout, done, state, voice, paused, rate, controlFile }

function end(res, status, body) {
  if (!res || res.writableEnded || res.destroyed) return;
  try {
    res.writeHead(status, {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Cache-Control": "no-store",
    });
    res.end(JSON.stringify(body));
  } catch (e) {}
}

function sendControl(entry, cmd) {
  if (!entry || !entry.controlFile) return;
  try { fs.appendFileSync(entry.controlFile, cmd + "\n"); } catch (e) {}
}

function cleanupFile(file) {
  if (!file) return;
  try { fs.unlinkSync(file); } catch (e) {}
}

function stopCurrent(reason) {
  const cur = current;
  if (!cur) return;
  current = null;
  try { cur.child.kill("SIGTERM"); } catch (e) {}
  cleanupFile(cur.controlFile);
  end(cur.res, 200, { ok: false, stopped: true, reason });
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new Error("request body too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")); }
      catch (e) { reject(new Error("invalid JSON")); }
    });
    req.on("error", reject);
  });
}

function speakArgs(body, voice) {
  const args = ["--voice", voice, "--assets", ASSETS];
  if (body.lang && /^(auto|[a-z]{2,3})$/.test(String(body.lang))) args.push("--lang", String(body.lang));
  const speed = Number(body.speed);
  if (Number.isFinite(speed) && speed >= 0.5 && speed <= 2) args.push("--speed", String(speed));
  const steps = Number(body.steps);
  if (Number.isInteger(steps) && steps >= 4 && steps <= 16) args.push("--steps", String(steps));
  return args;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://" + HOST);
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    });
    res.end();
    return;
  }
  if (url.pathname === "/status" || url.pathname === "/health") {
    end(res, 200, {
      ok: true,
      playing: !!current,
      paused: !!(current && current.paused),
      state: current ? current.state : "idle",
      rate: current ? current.rate : 1.0,
      voice: current ? current.voice : DEFAULT_VOICE,
      host: HOST,
      port: PORT,
    });
    return;
  }
  if (url.pathname === "/voices") {
    const child = spawn(process.execPath, [path.join(__dirname, "speak.mjs"), "--voices", "--voice", DEFAULT_VOICE, "--assets", ASSETS], { cwd: __dirname });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.on("error", () => end(res, 500, { ok: false, error: "voices failed" }));
    child.on("exit", () => {
      try { end(res, 200, JSON.parse(out || "{}")); }
      catch (e) { end(res, 500, { ok: false, error: "voices failed" }); }
    });
    return;
  }
  if (url.pathname === "/stop" && req.method === "POST") {
    stopCurrent("stop");
    end(res, 200, { ok: true });
    return;
  }
  if (url.pathname === "/pause" && req.method === "POST") {
    if (current) {
      current.paused = true;
      sendControl(current, "pause");
      end(res, 200, { ok: true, paused: true });
    } else {
      end(res, 200, { ok: true, paused: false });
    }
    return;
  }
  if (url.pathname === "/resume" && req.method === "POST") {
    if (current) {
      current.paused = false;
      sendControl(current, "resume");
      end(res, 200, { ok: true, paused: false });
    } else {
      end(res, 200, { ok: true, paused: false });
    }
    return;
  }
  if (url.pathname === "/rate" && req.method === "POST") {
    let body;
    try { body = await readJson(req); }
    catch (e) { end(res, 400, { ok: false, error: String(e.message || e) }); return; }
    const rate = Number(body.rate !== undefined ? body.rate : body.value);
    if (!Number.isFinite(rate) || rate < 0.5 || rate > 2.0) {
      end(res, 400, { ok: false, error: "rate must be between 0.5 and 2.0" });
      return;
    }
    if (current) {
      current.rate = rate;
      sendControl(current, "rate " + rate);
    }
    end(res, 200, { ok: true, rate });
    return;
  }
  if (url.pathname !== "/speak" || req.method !== "POST") {
    end(res, 404, { ok: false, error: "not found" });
    return;
  }

  let body;
  try {
    body = await readJson(req);
  } catch (e) {
    end(res, 400, { ok: false, error: String(e.message || e) });
    return;
  }
  const text = String(body.text || "").trim();
  if (!text) {
    end(res, 400, { ok: false, error: "empty text" });
    return;
  }
  let voice = DEFAULT_VOICE;
  if (body.voice !== undefined && body.voice !== "") {
    const wanted = String(body.voice);
    if (!VOICE_RE.test(wanted)) {
      end(res, 400, { ok: false, error: "invalid voice name" });
      return;
    }
    if (!fs.existsSync(voiceFile(wanted))) {
      end(res, 400, { ok: false, error: "unknown voice: " + wanted });
      return;
    }
    voice = wanted;
  }
  const rate = body.rate !== undefined && Number.isFinite(Number(body.rate))
    ? Math.max(0.5, Math.min(2.0, Number(body.rate)))
    : 1.0;

  stopCurrent("replaced");
  const controlFile = path.join(os.tmpdir(), "nerv-tts-ctl-" + process.pid + "-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8));
  try { fs.writeFileSync(controlFile, ""); } catch (e) {}
  const entry = { child: null, res, stderr: "", stdout: "", done: false, state: "loading", voice, paused: false, rate, controlFile };
  const child = spawn(
    process.execPath,
    [path.join(__dirname, "speak.mjs"), "--play", ...speakArgs(body, voice), "--rate", String(rate), "--control-file", controlFile],
    { cwd: __dirname, stdio: ["pipe", "pipe", "pipe"] },
  );
  entry.child = child;
  current = entry;
  if (body.wait === false) {
    end(res, 202, { ok: true, started: true });
    entry.res = null;
  }
  child.stderr.on("data", (d) => {
    entry.stderr = (entry.stderr + d.toString()).slice(-4000);
  });
  child.stdout.on("data", (d) => {
    entry.stdout += d.toString();
    let idx;
    while ((idx = entry.stdout.indexOf("\n")) >= 0) {
      const line = entry.stdout.slice(0, idx).trim();
      entry.stdout = entry.stdout.slice(idx + 1);
      if (!line) continue;
      try {
        const ev = JSON.parse(line);
        if (ev.state) entry.state = ev.state === "ready" ? "synthesizing" : ev.state;
        if (ev.voice && VOICE_RE.test(String(ev.voice))) entry.voice = String(ev.voice);
      } catch (e) {}
    }
  });
  child.on("error", (err) => {
    if (entry.done) return;
    entry.done = true;
    if (current === entry) current = null;
    cleanupFile(entry.controlFile);
    end(entry.res, 500, { ok: false, error: "spawn failed: " + (err.message || err) });
  });
  child.on("exit", (code, signal) => {
    if (entry.done) return;
    entry.done = true;
    if (current === entry) current = null;
    cleanupFile(entry.controlFile);
    if (code === 0) {
      end(entry.res, 200, { ok: true });
    } else {
      const err = (entry.stderr.split("\n").filter(Boolean).pop() || "").slice(0, 500);
      end(entry.res, 500, { ok: false, error: err || "tts exited with code " + code + " signal " + (signal || "") });
    }
  });
  child.stdin.on("error", () => {});
  child.stdin.end(text);
});

server.on("error", (err) => {
  if (err && err.code === "EADDRINUSE") process.exit(0);
  process.stderr.write("nerv-tts server error: " + (err && err.message ? err.message : err) + "\n");
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  process.stdout.write("nerv-tts listening on http://" + HOST + ":" + PORT + "\n");
});

for (const sig of ["SIGTERM", "SIGINT"]) {
  process.on(sig, () => {
    stopCurrent("shutdown");
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 300);
  });
}
