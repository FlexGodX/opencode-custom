// Tiny localhost bridge between the OpenCode Desktop GUI plugin and the local
// Supertonic 3 helper. It keeps no model in memory: each /speak spawns
// speak.mjs (loads ~0.4 s, synthesizes, plays via afplay), so idle RAM is only
// this Node process. One request speaks at a time; /stop or a new /speak kills
// the previous playback.
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HOST = "127.0.0.1";
const PORT = Number(process.env.NERV_TTS_PORT || 47831);
const MAX_BODY = 2 * 1024 * 1024;

let current = null; // { child, res, stderr, done }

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

function stopCurrent(reason) {
  const cur = current;
  if (!cur) return;
  current = null;
  try { cur.child.kill("SIGTERM"); } catch (e) {}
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
  if (url.pathname === "/status") {
    end(res, 200, { ok: true, playing: !!current });
    return;
  }
  if (url.pathname === "/stop" && req.method === "POST") {
    stopCurrent("stop");
    end(res, 200, { ok: true });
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
  const voice = /^[FM][1-5]$/.test(String(body.voice || "")) ? body.voice : "M1";

  stopCurrent("replaced");
  const entry = { child: null, res, stderr: "", done: false };
  const child = spawn(process.execPath, [path.join(__dirname, "speak.mjs"), "--play", "--voice", voice], {
    cwd: __dirname,
    stdio: ["pipe", "pipe", "pipe"],
  });
  entry.child = child;
  current = entry;
  child.stderr.on("data", (d) => {
    entry.stderr = (entry.stderr + d.toString()).slice(-4000);
  });
  child.stdout.on("data", () => {});
  child.on("error", (err) => {
    if (entry.done) return;
    entry.done = true;
    if (current === entry) current = null;
    end(res, 500, { ok: false, error: "spawn failed: " + (err.message || err) });
  });
  child.on("exit", (code, signal) => {
    if (entry.done) return;
    entry.done = true;
    if (current === entry) current = null;
    if (code === 0) {
      end(res, 200, { ok: true });
    } else {
      const err = (entry.stderr.split("\n").filter(Boolean).pop() || "").slice(0, 500);
      end(res, 500, { ok: false, error: err || "tts exited with code " + code + " signal " + (signal || "") });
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
