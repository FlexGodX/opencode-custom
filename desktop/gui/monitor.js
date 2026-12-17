// NERV widgets: pure DOM, no framework. Loaded by the generated gui-experimental.cjs.
// Every timer stops itself once its node leaves the document.

function nervTicker(node, ms, fn) {
  const id = setInterval(() => {
    if (!node.isConnected) return clearInterval(id);
    try { fn(); } catch (e) { clearInterval(id); }
  }, ms);
  return id;
}

function nervFmtInt(n) {
  return typeof n === "number" && isFinite(n) ? new Intl.NumberFormat("ru-RU").format(Math.round(n)) : "—";
}

function nervFmtCompact(n) {
  return typeof n === "number" && isFinite(n)
    ? new Intl.NumberFormat("ru-RU", { notation: "compact", maximumFractionDigits: 1 }).format(n)
    : "—";
}

function nervFmtCost(n) {
  if (typeof n !== "number" || !isFinite(n)) return "—";
  return n < 1 ? "$" + n.toFixed(4) : "$" + n.toFixed(2);
}

function nervFmtDur(sec) {
  const s = Math.max(0, Math.floor(sec));
  const p = (x) => String(x).padStart(2, "0");
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return (h ? p(h) + ":" : "") + p(m) + ":" + p(r);
}

// ---------------------------------------------------------------- monitor ---
function nervBuildMonitor(ctx) {
  const root = document.createElement("div");
  root.className = "nerv-mon";
  root.innerHTML = `
    <div class="nerv-mon-top">
      <div>
        <div class="nerv-mon-kicker">NERV · СЛУЖБА НАБЛЮДЕНИЯ</div>
        <div class="nerv-mon-title">МОНИТОР ХАРНЕСА</div>
        <div class="nerv-mon-desc">Статистика OpenCode: сеанс, модель, токены, стоимость, инструменты и активность по дням.</div>
      </div>
      <div class="nerv-mon-tags">
        <span class="nerv-tag" data-nv="tag-server">СЕРВЕР: —</span>
        <span class="nerv-tag nerv-tag--hot" data-nv="tag-status">СТАТУС: —</span>
      </div>
    </div>

    <div class="nerv-alerts">
      <div class="nerv-alert" data-nv="alert-session" data-variant="warning">
        <div class="nerv-alert-rail"></div>
        <div class="nerv-alert-body">
          <div class="nerv-alert-head">
            <span class="nerv-alert-label" data-nv="alert-session-label">СЕАНС</span>
            <span class="nerv-alert-title" data-nv="alert-session-title">ЗАГРУЗКА…</span>
          </div>
          <div class="nerv-alert-desc" data-nv="alert-session-desc">Опрос сервера OpenCode…</div>
        </div>
      </div>
      <div class="nerv-alert" data-nv="alert-tools" data-variant="nominal">
        <div class="nerv-alert-rail"></div>
        <div class="nerv-alert-body">
          <div class="nerv-alert-head">
            <span class="nerv-alert-label">ИНСТРУМЕНТЫ</span>
            <span class="nerv-alert-title" data-nv="alert-tools-title">—</span>
          </div>
          <div class="nerv-alert-desc" data-nv="alert-tools-desc">—</div>
        </div>
      </div>
    </div>

    <div class="nerv-tiles">
      <div class="nerv-tile">
        <div class="nerv-tile-k">СЕАНС</div>
        <div class="nerv-tile-v"><span data-nv="tile-session">—</span><small data-nv="tile-agent"></small></div>
        <div class="nerv-tile-bar"><i data-nv="tile-session-bar" style="width:0%"></i></div>
      </div>
      <div class="nerv-tile">
        <div class="nerv-tile-k">МОДЕЛЬ</div>
        <div class="nerv-tile-v is-small"><span data-nv="tile-model">—</span><small data-nv="tile-variant"></small></div>
        <div class="nerv-tile-bar"><i data-nv="tile-model-bar" style="width:0%"></i></div>
      </div>
      <div class="nerv-tile">
        <div class="nerv-tile-k">СТОИМОСТЬ СЕАНСА</div>
        <div class="nerv-tile-v"><span data-nv="tile-cost">—</span><small>USD</small></div>
        <div class="nerv-tile-bar"><i data-nv="tile-cost-bar" style="width:0%"></i></div>
      </div>
      <div class="nerv-tile">
        <div class="nerv-tile-k">ТОКЕНЫ СЕАНСА</div>
        <div class="nerv-tile-v"><span data-nv="tile-tokens">—</span><small>вх+вых</small></div>
        <div class="nerv-tile-bar"><i data-nv="tile-tokens-bar" style="width:0%"></i></div>
      </div>
    </div>

    <div class="nerv-grid">
      <div class="nerv-card nerv-card--wide">
        <div class="nerv-card-head"><span class="nerv-card-title">АКТИВНОСТЬ ПО ДНЯМ</span><span class="nerv-card-meta" data-nv="hex-meta">—</span></div>
        <div class="nerv-hex" data-hex></div>
      </div>

      <div class="nerv-card">
        <div class="nerv-card-head"><span class="nerv-card-title">ВРЕМЯ СЕАНСА</span><span class="nerv-card-meta">С НАЧАЛА СЕАНСА</span></div>
        <div class="nerv-cd" data-nv="elapsed">00:00</div>
        <div class="nerv-cd-bar"><i data-nv="elapsed-bar" style="width:0%"></i></div>
      </div>

      <div class="nerv-card">
        <div class="nerv-card-head"><span class="nerv-card-title">ШАГИ ПО ДНЯМ</span><span class="nerv-card-meta" data-nv="levels-meta">ПОСЛЕДНИЕ 16 ДНЕЙ</span></div>
        <div class="nerv-levels" data-levels></div>
      </div>

      <div class="nerv-card nerv-card--wide">
        <div class="nerv-card-head"><span class="nerv-card-title">КАРТА ХАРНЕСА</span><span class="nerv-card-meta" data-nv="map-meta">—</span></div>
        <svg class="nerv-map" viewBox="0 0 640 170" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
          <g class="nerv-map-wires">
            <path d="M118 48 H250 V128" />
            <path d="M250 48 H382" />
            <path d="M382 48 V128 H250" />
            <path d="M118 128 H250" />
            <path d="M250 88 H514" />
            <path d="M514 88 V48" />
            <path d="M514 128 V88" />
          </g>
          <g class="nerv-map-pulses">
            <circle r="2.4"><animateMotion dur="2.6s" repeatCount="indefinite" path="M118 48 H250 V128" /></circle>
            <circle r="2.4"><animateMotion dur="2.1s" repeatCount="indefinite" path="M250 48 H382" /></circle>
            <circle r="2.4"><animateMotion dur="2.9s" repeatCount="indefinite" path="M250 88 H514" /></circle>
            <circle r="2.4" class="is-red"><animateMotion dur="3.4s" repeatCount="indefinite" path="M514 128 V88" /></circle>
          </g>
          <g class="nerv-map-node" data-nv="node-server">
            <rect x="28" y="32" width="90" height="32" />
            <text x="73" y="52" data-nv="node-server-text">СЕРВЕР</text>
          </g>
          <g class="nerv-map-node" data-nv="node-session">
            <rect x="205" y="32" width="90" height="32" />
            <text x="250" y="52" data-nv="node-session-text">СЕАНС</text>
          </g>
          <g class="nerv-map-node" data-nv="node-model">
            <rect x="337" y="32" width="90" height="32" />
            <text x="382" y="52" data-nv="node-model-text">МОДЕЛЬ</text>
          </g>
          <g class="nerv-map-node" data-nv="node-agent">
            <rect x="205" y="112" width="90" height="32" />
            <text x="250" y="132" data-nv="node-agent-text">АГЕНТ</text>
          </g>
          <g class="nerv-map-node" data-nv="node-tabs">
            <rect x="469" y="32" width="90" height="32" />
            <text x="514" y="52" data-nv="node-tabs-text">ВКЛАДКИ</text>
          </g>
          <g class="nerv-map-node" data-nv="node-client">
            <rect x="469" y="112" width="90" height="32" />
            <text x="514" y="132" data-nv="node-client-text">КЛИЕНТ</text>
          </g>
        </svg>
      </div>

      <div class="nerv-card nerv-card--wide">
        <div class="nerv-card-head"><span class="nerv-card-title">ГРАФИК АКТИВНОСТИ</span><span class="nerv-card-meta" data-nv="scope-meta">ШАГИ ПО ДНЯМ</span></div>
        <svg class="nerv-scope" viewBox="0 0 640 110" preserveAspectRatio="none" aria-hidden="true">
          <g class="nerv-scope-grid">
            <path d="M0 27.5 H640 M0 55 H640 M0 82.5 H640 M160 0 V110 M320 0 V110 M480 0 V110" />
          </g>
          <polyline data-nv="scope" points="" />
        </svg>
      </div>

      <div class="nerv-card nerv-card--wide">
        <div class="nerv-card-head"><span class="nerv-card-title">СВОДКА ХАРНЕСА</span><span class="nerv-card-meta" data-nv="stats-meta">—</span></div>
        <div class="nerv-stats" data-nv="stats"></div>
      </div>
    </div>

    <div class="nerv-strips" aria-hidden="true"><i></i><i></i></div>
  `;

  const q = (sel) => root.querySelector(sel);
  const qa = (sel) => Array.from(root.querySelectorAll(sel));
  const setText = (slot, v) => {
    const el = q('[data-nv="' + slot + '"]');
    if (el) el.textContent = v === undefined || v === null || v === "" ? "—" : String(v);
  };
  const setWidth = (slot, pct) => {
    const el = q('[data-nv="' + slot + '"]');
    if (el) el.style.width = Math.max(0, Math.min(100, pct)).toFixed(1) + "%";
  };

  const view = {
    created: null,      // ms, session start
    started: Date.now(),// fallback start (page mount)
    statsAt: 0,
    stats: null,
    activity: [],
    sessionId: null,
    running: false,
    busySec: 0,
  };

  // ---- hex field from activity (80 days) --------------------------------
  const drawHex = (days) => {
    const host = q("[data-hex]");
    if (!host) return;
    const cols = 16, rows = 5, r = 15, w = Math.sqrt(3) * r, h = 1.5 * r;
    const svgW = cols * w + w / 2 + 8, svgH = rows * h + r / 2 + 10;
    const max = Math.max(1, ...days.map((d) => d.steps || 0));
    const cells = [];
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const cx = 6 + w / 2 + col * w + (row % 2 ? w / 2 : 0);
        const cy = 6 + r + row * h;
        const pts = [];
        for (let k = 0; k < 6; k++) {
          const a = (Math.PI / 180) * (60 * k + 30);
          pts.push((cx + r * Math.cos(a)).toFixed(1) + "," + (cy + r * Math.sin(a)).toFixed(1));
        }
        cells.push(`<polygon class="nerv-hex-cell" data-i="${row * cols + col}" points="${pts.join(" ")}" />`);
      }
    }
    host.innerHTML = `<svg viewBox="0 0 ${svgW.toFixed(0)} ${svgH.toFixed(0)}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${cells.join("")}</svg>`;
    const polys = Array.from(host.querySelectorAll("polygon"));
    // map the last 80 days into the grid, newest in the last cell
    const slice = days.slice(-polys.length);
    const offset = polys.length - slice.length;
    slice.forEach((d, i) => {
      const el = polys[offset + i];
      const steps = d.steps || 0;
      if (steps > 0) {
        const heat = steps / max;
        el.classList.add(heat > 0.62 ? "is-red" : "is-hot");
        el.style.animationDelay = `-${((i * 7) % 30) / 10}s`;
        el.setAttribute("data-tip", `${d.date || ""}: ${nervFmtInt(steps)} шагов`);
      }
    });
  };

  const drawLevels = (days) => {
    const host = q("[data-levels]");
    if (!host) return;
    const slice = days.slice(-16);
    const max = Math.max(1, ...slice.map((d) => d.steps || 0));
    if (!slice.length) { host.innerHTML = ""; return; }
    host.innerHTML = slice.map((d) => {
      const pct = Math.max(4, Math.round(((d.steps || 0) / max) * 100));
      return `<i style="--h:${pct}%;height:${pct}%;animation:none;transform:none;opacity:1" title="${d.date || ""}: ${nervFmtInt(d.steps || 0)}"></i>`;
    }).join("");
  };

  const drawScope = (days) => {
    const line = q('[data-nv="scope"]');
    if (!line) return;
    const slice = days.slice(-60);
    if (slice.length < 2) { line.setAttribute("points", "0,104 640,104"); return; }
    const max = Math.max(1, ...slice.map((d) => d.steps || 0));
    const pts = slice.map((d, i) => {
      const x = (i / (slice.length - 1)) * 640;
      const y = 106 - ((d.steps || 0) / max) * 98;
      return x.toFixed(1) + "," + y.toFixed(1);
    });
    line.setAttribute("points", pts.join(" "));
  };

  const renderStats = (stats, session, activeMap, tabs, server) => {
    // ---- tags / header
    setText("tag-server", server && server.name ? "СЕРВЕР: " + server.name : "СЕРВЕР: ЛОКАЛЬНЫЙ");
    setText("tag-status", "СТАТУС: " + (view.running ? "РАБОТАЕТ" : "ГОТОВ"));
    const tagStatus = q('[data-nv="tag-status"]');
    if (tagStatus) tagStatus.classList.toggle("nerv-tag--hot", !view.running);

    // ---- alerts
    const alertSession = q('[data-nv="alert-session"]');
    const shortId = view.sessionId ? "#" + String(view.sessionId).replace(/^ses_/i, "").slice(0, 6).toUpperCase() : "—";
    if (alertSession) alertSession.setAttribute("data-variant", view.running ? "warning" : "nominal");
    setText("alert-session-label", view.running ? "ВЫПОЛНЕНИЕ" : "ОЖИДАНИЕ");
    setText("alert-session-title", "СЕАНС " + shortId + (view.running ? " · ИДЁТ РАБОТА" : " · ГОТОВ"));
    const modelStr = session && session.model ? String(session.model.providerID || "") + " / " + String(session.model.id || "") + (session.model.variant ? " · " + session.model.variant : "") : "—";
    setText("alert-session-desc", "Агент: " + (session && session.agent ? session.agent : "—") + " · Модель: " + modelStr + " · Вкладок: " + tabs.length);

    const tools = (stats && stats.tools) || null;
    const totals = (tools && tools.totals) || {};
    const failed = totals.failed || 0, unfinished = totals.unfinished || 0;
    const alertTools = q('[data-nv="alert-tools"]');
    const toolsBad = failed > 0 || unfinished > 0;
    if (alertTools) alertTools.setAttribute("data-variant", toolsBad ? "emergency" : "nominal");
    setText("alert-tools-title", toolsBad
      ? "СБОЕВ: " + nervFmtInt(failed) + " · НЕЗАВЕРШЕНО: " + nervFmtInt(unfinished)
      : "СБОЕВ НЕТ · ВЫЗОВОВ: " + nervFmtInt(totals.calls || 0));
    setText("alert-tools-desc", "Успешно: " + nervFmtInt(totals.succeeded || 0) + " из " + nervFmtInt(totals.calls || 0) + " вызовов инструментов за всё время.");

    // ---- tiles
    setText("tile-session", shortId);
    setText("tile-agent", session && session.agent ? session.agent : "");
    setWidth("tile-session-bar", tabs.length ? Math.min(100, tabs.length * 10) : 0);

    const modelId = session && session.model && session.model.id ? String(session.model.id) : "—";
    setText("tile-model", modelId);
    setText("tile-variant", session && session.model && session.model.variant ? session.model.variant : "");
    setWidth("tile-model-bar", 100);

    const cost = session && typeof session.cost === "number" ? session.cost : null;
    setText("tile-cost", nervFmtCost(cost));
    setWidth("tile-cost-bar", cost ? Math.min(100, Math.log10(1 + cost * 1000) * 30) : 0);

    const tk = (session && session.tokens) || {};
    const inTok = tk.input || 0, outTok = tk.output || 0, reTok = tk.reasoning || 0;
    setText("tile-tokens", nervFmtCompact(inTok + outTok + reTok));
    setWidth("tile-tokens-bar", inTok ? Math.min(100, (outTok / inTok) * 100) : 0);

    // ---- map nodes
    setText("node-server-text", server && server.name ? String(server.name).split(".")[0].slice(0, 12).toUpperCase() : "СЕРВЕР");
    setText("node-session-text", "СЕАНС " + (view.sessionId ? String(view.sessionId).replace(/^ses_/i, "").slice(0, 4).toUpperCase() : "—"));
    setText("node-model-text", modelId.length > 12 ? modelId.slice(0, 12).toUpperCase() : modelId.toUpperCase());
    setText("node-agent-text", "АГЕНТ " + (session && session.agent ? String(session.agent).toUpperCase() : "—"));
    setText("node-tabs-text", "ВКЛАДКИ " + tabs.length);
    setText("node-client-text", "V" + (ctx.app && ctx.app.version ? ctx.app.version : "—"));
    const nodeSession = q('[data-nv="node-session"]');
    if (nodeSession) nodeSession.classList.toggle("is-red", view.running);
    setText("map-meta", view.running ? "СЕАНС АКТИВЕН" : "СОЕДИНЕНИЯ В НОРМЕ");

    // ---- stats table
    const host = q('[data-nv="stats"]');
    if (!host) return;
    const st = stats || {};
    const stTok = st.tokens || {};
    const cache = stTok.cache || {};
    const range = st.range || {};
    const fmtDate = (ms) => {
      if (!ms) return "—";
      try { return new Date(ms).toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric" }); } catch (e) { return "—"; }
    };
    const rows = [
      ["СЕССИИ", nervFmtInt(st.sessions) + (st.subagents ? " (+" + nervFmtInt(st.subagents) + " субагентов)" : "")],
      ["ПРОМПТЫ", nervFmtInt(st.prompts)],
      ["ШАГИ", nervFmtInt(st.steps)],
      ["ИНСТРУМЕНТЫ", nervFmtInt(totals.calls) + " вызовов · " + nervFmtInt(totals.succeeded) + " успешно · " + nervFmtInt(totals.failed) + " сбоев"],
      ["ТОКЕНЫ ВХОД", nervFmtCompact(stTok.input)],
      ["ТОКЕНЫ ВЫХОД", nervFmtCompact(stTok.output)],
      ["РАССУЖДЕНИЯ", nervFmtCompact(stTok.reasoning)],
      ["КЭШ (ЧТЕНИЕ / ЗАПИСЬ)", nervFmtCompact(cache.read) + " / " + nervFmtCompact(cache.write)],
      ["СТОИМОСТЬ ВСЕГО", nervFmtCost(st.cost)],
      ["АКТИВНЫЕ ДНИ", nervFmtInt(st.activeDays) + (st.streak ? " · серия " + nervFmtInt(st.streak) + " дн." : "")],
      ["ПЕРИОД", fmtDate(range.from) + " — " + fmtDate(range.to)],
      ["СЕРВЕР", (server && server.name ? server.name : "—") + (server && server.url ? " · " + server.url : "")],
      ["КЛИЕНТ", "OpenCode v" + (ctx.app && ctx.app.version ? ctx.app.version : "—") + " · " + (ctx.app && ctx.app.platform ? ctx.app.platform : "—") + (ctx.mode ? " · тема " + ctx.mode : "")],
    ];
    host.innerHTML = rows.map(([k, v]) => `<div class="nerv-stat"><span>${k}</span><b>${v === undefined || v === null || v === "" ? "—" : String(v)}</b></div>`).join("");
    setText("stats-meta", "ЗА ВСЁ ВРЕМЯ · " + fmtDate(range.from) + " — " + fmtDate(range.to));
  };

  const refresh = async () => {
    const c = ctx.client;
    if (!c) return;
    let activeMap = {};
    try { activeMap = (await c.session.active()) || {}; } catch (e) {}
    let tabs = [];
    try { tabs = ctx.tabs.list() || []; } catch (e) {}
    let cur = null;
    try { cur = ctx.sessions.current(); } catch (e) {}
    const activeTab = tabs.find((t) => t.active) || tabs[0] || null;
    const sid = (cur && cur.id) || (activeTab && activeTab.session && activeTab.session.id) || view.sessionId;
    view.sessionId = sid || view.sessionId;
    view.running = !!(sid && activeMap[sid] && activeMap[sid].type && activeMap[sid].type !== "idle");

    let session = null, stats = view.stats;
    if (sid && !root.isConnected) return;
    if (sid) {
      try { session = await c.session.get({ sessionID: sid }); } catch (e) {}
      if (Date.now() - view.statsAt > 12000) {
        try { view.stats = (await c.session.stats({ sessionID: sid })) || view.stats; view.statsAt = Date.now(); } catch (e) {}
        stats = view.stats;
      }
    }
    if (session && session.time && session.time.created) view.created = session.time.created;
    if (session && session.time && session.time.busy && view.created && view.running) view.busySec = Math.max(0, (Date.now() - view.created) / 1000);

    let server = null;
    try {
      const ids = (ctx.servers && ctx.servers.list && ctx.servers.list()) || [];
      if (ids.length && ctx.servers.get) server = ctx.servers.get(ids[0]);
    } catch (e) {}
    ctx.mode = "";
    try { ctx.mode = ctx.appearance && ctx.appearance.mode ? (ctx.appearance.mode() === "dark" ? "тёмная" : "светлая") : ""; } catch (e) {}

    const days = (stats && Array.isArray(stats.activity) ? stats.activity : []).slice().sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));
    view.activity = days;
    drawHex(days);
    drawLevels(days);
    drawScope(days);
    setText("hex-meta", days.length ? days.length + " ДНЕЙ · МАКС " + nervFmtInt(Math.max(...days.map((d) => d.steps || 0))) + " ШАГОВ" : "НЕТ ДАННЫХ");
    setText("scope-meta", days.length ? "ШАГИ · " + days.length + " ДНЕЙ" : "ШАГИ ПО ДНЯМ");
    setText("levels-meta", days.length ? "ПОСЛЕДНИЕ " + Math.min(16, days.length) + " ДНЕЙ" : "ПОСЛЕДНИЕ 16 ДНЕЙ");
    renderStats(stats, session, activeMap, tabs, server);
  };

  const tickClock = () => {
    const since = view.created || view.started;
    const sec = (Date.now() - since) / 1000;
    setText("elapsed", nervFmtDur(sec));
    setWidth("elapsed-bar", ((sec % 60) / 60) * 100);
  };

  tickClock();
  refresh();
  nervTicker(root, 1000, tickClock);
  nervTicker(root, 3000, () => { refresh(); });
  return root;
}

// ----------------------------------------------------------------- strip ---
function nervBuildStrip(ctx) {
  const bar = document.createElement("div");
  bar.className = "nerv-strip";
  bar.id = "nerv-strip";
  bar.setAttribute("aria-hidden", "true");
  bar.innerHTML = `
    <span class="nerv-strip-dot"></span>
    <span class="nerv-strip-label" data-strip-state>СИСТЕМА: НОРМА</span>
    <div class="nerv-strip-ticker"><div class="nerv-strip-track" data-strip-track></div></div>
    <span class="nerv-strip-clock" data-strip-clock>--:--:--</span>
  `;
  const track = bar.querySelector("[data-strip-track]");
  const clock = bar.querySelector("[data-strip-clock]");
  const state = bar.querySelector("[data-strip-state]");
  const esc = (v) => String(v).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
  const text = (el) => ((el && el.textContent) || "").replace(/\s+/g, " ").trim();
  const LEVEL = /^(max|high|medium|low|min|макс|высокий|средний|низкий)$/i;
  const AGENT = /^(build|plan|general|explore|review|сборка|план)$/i;
  const COMPACT = /^\d[\d\s.,]*\s*(тыс\.?|млн|k|m)$/i;

  const snapshot = () => {
    const out = [];
    const add = (k, v) => {
      if (v !== undefined && v !== null && String(v).length) out.push([k, String(v)]);
    };
    let sess = null, tabs = [], srv = null;
    try { sess = ctx.sessions && ctx.sessions.current && ctx.sessions.current(); } catch (e) {}
    try { tabs = (ctx.tabs && ctx.tabs.list && ctx.tabs.list()) || []; } catch (e) {}
    try {
      const ids = (ctx.servers && ctx.servers.list && ctx.servers.list()) || [];
      srv = ids.length && ctx.servers.get ? ctx.servers.get(ids[0]) : null;
    } catch (e) {}

    // live values from the app DOM (model pill, reasoning level, token counter)
    let model = "", level = "", agent = "", tokens = "";
    try {
      for (const b of document.querySelectorAll('[data-component="button-v2"]')) {
        if (b.closest("#nerv-strip")) continue;
        const t = text(b);
        if (!model && t.includes(" / ") && t.length > 8) model = t;
        else if (!level && t.length <= 10 && LEVEL.test(t)) level = t;
        else if (!agent && t.length <= 12 && AGENT.test(t)) agent = t;
      }
    } catch (e) {}
    let busy = false;
    try {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        const p = node.parentElement;
        if (!p || p.closest("#nerv-strip") || p.closest('[contenteditable="true"]') || p.closest("textarea")) continue;
        const t = (node.nodeValue || "").trim();
        if (!t) continue;
        if (!tokens && t.length <= 14 && COMPACT.test(t)) tokens = t;
        if (!busy && /^(Работает|Working|Running|Выполняется)$/i.test(t)) busy = true;
        if (tokens && busy) break;
      }
    } catch (e) {}

    if (sess && sess.id) add("СЕАНС", "#" + String(sess.id).replace(/^ses_/i, "").slice(0, 6).toUpperCase());
    if (sess && sess.directory) add("ПРОЕКТ", String(sess.directory).split("/").filter(Boolean).pop());
    if (model) add("МОДЕЛЬ", model + (level ? " · " + level : ""));
    if (agent) add("АГЕНТ", agent);
    if (tokens) add("КОНТЕКСТ", tokens);
    add("ВКЛАДОК", String(tabs.length));
    add("СТАТУС", busy ? "РАБОТАЕТ" : "ГОТОВ");
    if (srv && srv.name) add("СЕРВЕР", srv.name);
    else if (sess && sess.local !== undefined) add("СЕРВЕР", sess.local ? "ЛОКАЛЬНЫЙ" : "УДАЛЁННЫЙ");
    if (ctx.app && ctx.app.version) add("OpenCode", "v" + ctx.app.version);
    try {
      if (ctx.appearance && ctx.appearance.mode) add("ТЕМА", ctx.appearance.mode() === "dark" ? "ТЁМНАЯ" : "СВЕТЛАЯ");
    } catch (e) {}
    return { items: out, busy };
  };

  const paint = () => {
    try {
      const { items, busy } = snapshot();
      const html = items.map(([k, v]) => `<span>${esc(k)}: <b>${esc(v)}</b></span>`).join("<i>///</i>");
      if (track.dataset.sig !== html) {
        track.dataset.sig = html;
        track.innerHTML = html + "<i>///</i>" + html;
      }
      if (state) state.textContent = busy ? "СИСТЕМА: РАБОТА" : "СИСТЕМА: НОРМА";
      bar.classList.toggle("is-busy", busy);
    } catch (e) {}
    const d = new Date();
    const p = (n) => String(n).padStart(2, "0");
    if (clock) clock.textContent = p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds());
  };
  paint();
  nervTicker(bar, 1000, paint);
  return bar;
}

const NERV_ICON = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M8 1.5 14 5v6l-6 3.5L2 11V5l6-3.5Z" stroke="currentColor" stroke-width="1.3"/><path d="M8 5.2 10.6 6.7v2.6L8 10.8 5.4 9.3V6.7L8 5.2Z" fill="currentColor"/></svg>';
