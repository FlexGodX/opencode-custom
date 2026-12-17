// NERV voice: local TTS button next to "copy response" on every assistant text part,
// plus a top-right playback HUD (pause/resume, speed, stop, global disable toggle).
// Talks to the standalone localhost TTS service in tts/ (no cloud, no key).

const NERV_TTS_URL = "http://127.0.0.1:47831";
// "" = use the service default voice (NERV_TTS_VOICE, else M1); set F1..F5, M1..M5 or a custom voice name to override for OpenCode only.
const NERV_TTS_VOICE = "";
const NERV_TTS_RATES = [0.75, 1, 1.25, 1.5, 1.75, 2];
const NERV_TTS_KEY_ENABLED = "nerv-tts-enabled";
const NERV_TTS_KEY_RATE = "nerv-tts-rate";

const NERV_SPEAK_ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 16 16" fill="none" data-slot="icon-svg" aria-hidden="true">' +
  '<path d="M2.5 6v4h2.6L8.5 13V3L5.1 6H2.5Z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/>' +
  '<path class="nerv-speak-wave" d="M10.6 6.1a2.9 2.9 0 0 1 0 3.8M12.3 4.5a5.1 5.1 0 0 1 0 7" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>' +
  "</svg>";

function nervSpeakPlainText(body) {
  const out = [];
  const block = /^(P|DIV|LI|UL|OL|TR|TABLE|BLOCKQUOTE|H[1-6]|SECTION|ARTICLE|HR)$/;
  const walk = (node) => {
    if (!node) return;
    if (node.nodeType === 3) {
      out.push(node.nodeValue || "");
      return;
    }
    if (node.nodeType !== 1) return;
    const tag = node.tagName;
    if (tag === "PRE" || tag === "SCRIPT" || tag === "STYLE" || tag === "SVG" || tag === "BUTTON" || tag === "NOSCRIPT") return;
    if (tag === "BR") { out.push("\n"); return; }
    if (tag === "TD" || tag === "TH") out.push(" ");
    const isBlock = block.test(tag);
    if (isBlock) out.push("\n");
    for (const child of Array.from(node.childNodes)) walk(child);
    if (isBlock) out.push("\n");
  };
  walk(body);
  return out
    .join("")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function nervSpeakInstall(ctx) {
  if (typeof document === "undefined" || !document.body) return () => {};
  if (window.__nervSpeakInstalled) return window.__nervSpeakCleanup || (() => {});
  window.__nervSpeakInstalled = true;

  const clampRate = (r) => (Number.isFinite(r) ? Math.max(0.5, Math.min(2.0, r)) : 1.0);
  let ttsEnabled = true;
  let ttsRate = 1.0;
  try {
    ttsEnabled = localStorage.getItem(NERV_TTS_KEY_ENABLED) !== "0";
    const savedRate = parseFloat(localStorage.getItem(NERV_TTS_KEY_RATE));
    if (Number.isFinite(savedRate)) ttsRate = clampRate(savedRate);
  } catch (e) {}
  const status = { playing: false, paused: false, state: "idle", rate: ttsRate, voice: "" };
  let activeBtn = null;
  let activeToken = 0;

  const fmtRate = (r) => (Number(r) === 1 ? "1.0" : String(Number(r))) + "×";

  // ---- top-right HUD --------------------------------------------------------
  const hud = document.createElement("div");
  hud.id = "nerv-tts-hud";
  hud.innerHTML =
    '<div class="nerv-tts-panel" data-nv="panel" hidden>' +
    '<div class="nerv-tts-head"><span class="nerv-tts-dot"></span><span class="nerv-tts-title" data-nv="title">ОЗВУЧКА</span><span class="nerv-tts-voice" data-nv="voice"></span></div>' +
    '<div class="nerv-tts-row">' +
    '<button type="button" class="nerv-tts-btn" data-act="pause" title="Пауза" aria-label="Пауза">⏸</button>' +
    '<button type="button" class="nerv-tts-btn" data-act="slower" title="Медленнее" aria-label="Медленнее">−</button>' +
    '<span class="nerv-tts-rate" data-nv="rate">1.0×</span>' +
    '<button type="button" class="nerv-tts-btn" data-act="faster" title="Быстрее" aria-label="Быстрее">+</button>' +
    '<button type="button" class="nerv-tts-btn nerv-tts-stop" data-act="stop" title="Остановить" aria-label="Остановить">■</button>' +
    "</div></div>" +
    '<button type="button" class="nerv-tts-toggle" data-nv="toggle" title="Отключить озвучку">' +
    '<span class="nerv-tts-toggle-dot"></span><span data-nv="toggle-text">TTS: ВКЛ</span></button>';
  document.body.appendChild(hud);
  const panel = hud.querySelector('[data-nv="panel"]');
  const titleEl = hud.querySelector('[data-nv="title"]');
  const voiceEl = hud.querySelector('[data-nv="voice"]');
  const rateEl = hud.querySelector('[data-nv="rate"]');
  const toggleBtn = hud.querySelector('[data-nv="toggle"]');
  const toggleText = hud.querySelector('[data-nv="toggle-text"]');
  const pauseBtn = hud.querySelector('[data-act="pause"]');
  const btn = (act) => hud.querySelector('[data-act="' + act + '"]');

  const savePrefs = () => {
    try {
      localStorage.setItem(NERV_TTS_KEY_ENABLED, ttsEnabled ? "1" : "0");
      localStorage.setItem(NERV_TTS_KEY_RATE, String(ttsRate));
    } catch (e) {}
  };

  const updateHud = () => {
    toggleBtn.classList.toggle("is-off", !ttsEnabled);
    toggleText.textContent = ttsEnabled ? "TTS: ВКЛ" : "TTS: ВЫКЛ";
    toggleBtn.title = ttsEnabled ? "Отключить озвучку (не синтезировать)" : "Включить озвучку";
    toggleBtn.setAttribute("aria-pressed", ttsEnabled ? "true" : "false");
    const show = ttsEnabled && status.playing;
    panel.hidden = !show;
    if (!show) return;
    titleEl.textContent = status.paused ? "ПАУЗА" : status.state === "playing" ? "ОЗВУЧКА" : "СИНТЕЗ…";
    voiceEl.textContent = status.voice ? status.voice.toUpperCase() : "";
    rateEl.textContent = fmtRate(status.rate);
    pauseBtn.textContent = status.paused ? "▶" : "⏸";
    pauseBtn.title = status.paused ? "Продолжить" : "Пауза";
    pauseBtn.setAttribute("aria-label", pauseBtn.title);
    for (const b of panel.querySelectorAll(".nerv-tts-btn")) b.disabled = !status.playing;
    pauseBtn.disabled = false;
    btn("stop").disabled = false;
  };

  const updateSpeakButtons = () => {
    for (const b of document.querySelectorAll("[data-nerv-speak]")) {
      b.classList.toggle("is-off", !ttsEnabled);
      if (b.dataset.nervState === "idle" || b.dataset.nervState === "error") {
        const t = ttsEnabled ? "Озвучить ответ локально (Supertonic 3)" : "TTS выключен (включи в правом верхнем углу)";
        b.setAttribute("aria-label", t);
        b.title = t;
      }
    }
  };

  const setState = (b, state, title) => {
    if (!b) return;
    b.dataset.nervState = state;
    b.setAttribute("aria-pressed", state === "loading" || state === "playing" ? "true" : "false");
    b.setAttribute("aria-label", title);
    b.title = title;
  };

  const reset = (b, token) => {
    if (token && token !== activeToken) return;
    if (b) {
      const t = ttsEnabled ? "Озвучить ответ локально (Supertonic 3)" : "TTS выключен (включи в правом верхнем углу)";
      setState(b, "idle", t);
    }
    if (!token || token === activeToken) activeBtn = null;
    updateHud();
  };

  const pollStatus = async () => {
    try {
      const res = await fetch(NERV_TTS_URL + "/status", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      status.playing = !!data.playing;
      status.paused = !!data.paused;
      status.state = data.state || (status.playing ? "playing" : "idle");
      if (data.voice) status.voice = String(data.voice);
      if (Number.isFinite(Number(data.rate)) && Number(data.rate) > 0) status.rate = Number(data.rate);
      updateHud();
    } catch (e) {}
  };

  const stopPlayback = async () => {
    activeToken++;
    const prev = activeBtn;
    if (prev) reset(prev, activeToken);
    status.playing = false;
    status.paused = false;
    updateHud();
    try { await fetch(NERV_TTS_URL + "/stop", { method: "POST" }); } catch (e) {}
  };

  toggleBtn.addEventListener("click", async () => {
    ttsEnabled = !ttsEnabled;
    savePrefs();
    if (!ttsEnabled) {
      activeToken++;
      if (activeBtn) reset(activeBtn, activeToken);
      status.playing = false;
      status.paused = false;
      try { await fetch(NERV_TTS_URL + "/stop", { method: "POST" }); } catch (e) {}
    }
    updateHud();
    updateSpeakButtons();
  });

  hud.addEventListener("click", async (e) => {
    const target = e.target && e.target.closest ? e.target.closest("[data-act]") : null;
    if (!target) return;
    const act = target.dataset.act;
    if (act === "pause") {
      const toPause = !status.paused;
      status.paused = toPause;
      updateHud();
      try { await fetch(NERV_TTS_URL + (toPause ? "/pause" : "/resume"), { method: "POST" }); } catch (err) {}
      void pollStatus();
    } else if (act === "slower" || act === "faster") {
      let idx = NERV_TTS_RATES.findIndex((r) => Math.abs(r - ttsRate) < 0.01);
      if (idx < 0) idx = NERV_TTS_RATES.indexOf(1);
      idx = Math.max(0, Math.min(NERV_TTS_RATES.length - 1, idx + (act === "faster" ? 1 : -1)));
      ttsRate = NERV_TTS_RATES[idx];
      savePrefs();
      status.rate = status.playing ? ttsRate : status.rate;
      updateHud();
      try {
        await fetch(NERV_TTS_URL + "/rate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ rate: ttsRate }),
        });
      } catch (err) {}
    } else if (act === "stop") {
      await stopPlayback();
    }
  });

  // ---- speak buttons in responses ------------------------------------------
  const stop = async () => {
    await stopPlayback();
  };

  const speak = async (part, b) => {
    if (activeBtn === b && b.dataset.nervState !== "idle" && b.dataset.nervState !== "error") {
      await stop();
      return;
    }
    if (!ttsEnabled) {
      setState(b, "error", "TTS выключен (включи в правом верхнем углу)");
      const tok = activeToken;
      setTimeout(() => { if (activeToken === tok && b.dataset.nervState === "error") reset(b, null); }, 1500);
      return;
    }
    if (activeBtn) {
      const prev = activeBtn;
      activeToken++;
      reset(prev, activeToken);
      try { await fetch(NERV_TTS_URL + "/stop", { method: "POST" }); } catch (e) {}
    }
    const body = part.querySelector('[data-slot="text-part-body"]');
    const text = nervSpeakPlainText(body);
    const token = ++activeToken;
    activeBtn = b;
    if (!text) {
      setState(b, "error", "В ответе нет текста для озвучки");
      setTimeout(() => { if (activeToken === token) reset(b, token); }, 2500);
      return;
    }
    setState(b, "loading", "Синтез речи…");
    status.playing = true;
    status.paused = false;
    status.state = "loading";
    status.rate = ttsRate;
    updateHud();
    try {
      const payload = NERV_TTS_VOICE ? { text, voice: NERV_TTS_VOICE, rate: ttsRate } : { text, rate: ttsRate };
      const res = await fetch(NERV_TTS_URL + "/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (token !== activeToken) return;
      if (res.ok && data.ok) {
        reset(b, token);
      } else if (data && data.stopped) {
        reset(b, token);
      } else {
        setState(b, "error", "TTS: " + (data && data.error ? String(data.error).slice(0, 120) : "ошибка"));
        setTimeout(() => { if (activeToken === token) reset(b, token); }, 4000);
      }
    } catch (e) {
      if (token !== activeToken) return;
      setState(b, "error", "Локальный TTS не запущен — выполни python3 desktop/install.py");
      setTimeout(() => { if (activeToken === token) reset(b, token); }, 4000);
    } finally {
      if (token === activeToken) {
        status.playing = false;
        status.paused = false;
        updateHud();
      }
    }
  };

  const makeButton = (part) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "nerv-speak-btn";
    b.dataset.nervSpeak = "1";
    b.dataset.component = "icon-button-v2";
    b.dataset.size = "small";
    b.dataset.variant = "ghost-muted";
    b.dataset.nervState = "idle";
    b.setAttribute("aria-pressed", "false");
    b.innerHTML = NERV_SPEAK_ICON;
    b.addEventListener("mousedown", (e) => e.preventDefault());
    b.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      void speak(part, b);
    });
    return b;
  };

  const scan = () => {
    try {
      for (const part of document.querySelectorAll('[data-component="text-part"]')) {
        const wrap = part.querySelector('[data-slot="text-part-copy-wrapper"]');
        if (!wrap) continue;
        if (wrap.querySelector('[data-nerv-speak]')) continue;
        if (!part.querySelector('[data-slot="text-part-body"]')) continue;
        const b = makeButton(part);
        const first = wrap.firstElementChild;
        const copy = first && first.matches('[data-component="tooltip-v2-trigger"]') ? first : null;
        if (copy && copy.nextSibling) wrap.insertBefore(b, copy.nextSibling);
        else wrap.appendChild(b);
        updateSpeakButtons();
      }
    } catch (e) {}
  };

  let queued = false;
  const schedule = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      scan();
    });
  };

  const observer = new MutationObserver(schedule);
  observer.observe(document.body, { childList: true, subtree: true });
  scan();
  updateHud();
  const timer = setInterval(scan, 1500);
  const pollTimer = setInterval(() => { void pollStatus(); }, 800);
  void pollStatus();
  window.__nervSpeakCleanup = () => {
    observer.disconnect();
    clearInterval(timer);
    clearInterval(pollTimer);
    hud.remove();
    window.__nervSpeakInstalled = false;
  };
  return window.__nervSpeakCleanup;
}
