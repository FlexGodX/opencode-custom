// NERV voice: local TTS button next to "copy response" on every assistant text part.
// Talks to the standalone localhost TTS service in tts/ (no cloud, no key).

const NERV_TTS_URL = "http://127.0.0.1:47831";
// "" = use the service default voice (NERV_TTS_VOICE, else M1); set F1..F5, M1..M5 or a custom voice name to override for OpenCode only.
const NERV_TTS_VOICE = "";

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

  let activeBtn = null;
  let activeToken = 0;

  const setState = (btn, state, title) => {
    if (!btn) return;
    btn.dataset.nervState = state;
    btn.setAttribute("aria-pressed", state === "loading" || state === "playing" ? "true" : "false");
    btn.setAttribute("aria-label", title);
    btn.title = title;
  };

  const reset = (btn, token) => {
    if (token && token !== activeToken) return;
    if (btn) setState(btn, "idle", "Озвучить ответ локально (Supertonic 3)");
    if (!token || token === activeToken) activeBtn = null;
  };

  const stop = async () => {
    activeToken++;
    try { await fetch(NERV_TTS_URL + "/stop", { method: "POST" }); } catch (e) {}
    if (activeBtn) reset(activeBtn, null);
  };

  const speak = async (part, btn) => {
    if (activeBtn === btn && btn.dataset.nervState !== "idle" && btn.dataset.nervState !== "error") {
      await stop();
      return;
    }
    if (activeBtn) {
      const prev = activeBtn;
      activeToken++;
      reset(prev, null);
      try { await fetch(NERV_TTS_URL + "/stop", { method: "POST" }); } catch (e) {}
    }
    const body = part.querySelector('[data-slot="text-part-body"]');
    const text = nervSpeakPlainText(body);
    const token = ++activeToken;
    activeBtn = btn;
    if (!text) {
      setState(btn, "error", "В ответе нет текста для озвучки");
      setTimeout(() => { if (activeToken === token) reset(btn, token); }, 2500);
      return;
    }
    setState(btn, "loading", "Синтез речи…");
    try {
      const res = await fetch(NERV_TTS_URL + "/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(NERV_TTS_VOICE ? { text, voice: NERV_TTS_VOICE } : { text }),
      });
      const data = await res.json().catch(() => ({}));
      if (token !== activeToken) return;
      if (res.ok && data.ok) {
        reset(btn, token);
      } else if (data && data.stopped) {
        reset(btn, token);
      } else {
        setState(btn, "error", "TTS: " + (data && data.error ? String(data.error).slice(0, 120) : "ошибка"));
        setTimeout(() => { if (activeToken === token) reset(btn, token); }, 4000);
      }
    } catch (e) {
      if (token !== activeToken) return;
      setState(btn, "error", "Локальный TTS не запущен — выполни python3 desktop/install.py");
      setTimeout(() => { if (activeToken === token) reset(btn, token); }, 4000);
    }
  };

  const makeButton = (part) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "nerv-speak-btn";
    btn.dataset.nervSpeak = "1";
    btn.dataset.component = "icon-button-v2";
    btn.dataset.size = "small";
    btn.dataset.variant = "ghost-muted";
    btn.dataset.nervState = "idle";
    btn.setAttribute("aria-pressed", "false");
    btn.setAttribute("aria-label", "Озвучить ответ локально (Supertonic 3)");
    btn.title = "Озвучить ответ локально (Supertonic 3)";
    btn.innerHTML = NERV_SPEAK_ICON;
    btn.addEventListener("mousedown", (e) => e.preventDefault());
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      void speak(part, btn);
    });
    return btn;
  };

  const scan = () => {
    try {
      for (const part of document.querySelectorAll('[data-component="text-part"]')) {
        const wrap = part.querySelector('[data-slot="text-part-copy-wrapper"]');
        if (!wrap) continue;
        if (wrap.querySelector('[data-nerv-speak]')) continue;
        if (!part.querySelector('[data-slot="text-part-body"]')) continue;
        const btn = makeButton(part);
        const first = wrap.firstElementChild;
        const copy = first && first.matches('[data-component="tooltip-v2-trigger"]') ? first : null;
        if (copy && copy.nextSibling) wrap.insertBefore(btn, copy.nextSibling);
        else wrap.appendChild(btn);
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
  const timer = setInterval(scan, 1500);
  window.__nervSpeakCleanup = () => {
    observer.disconnect();
    clearInterval(timer);
    window.__nervSpeakInstalled = false;
  };
  return window.__nervSpeakCleanup;
}
