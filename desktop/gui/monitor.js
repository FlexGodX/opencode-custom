// NERV widgets: pure DOM, no framework. Loaded by the generated gui-experimental.cjs.
// Every timer stops itself once its node leaves the document.

function nervTicker(node, ms, fn) {
  const id = setInterval(() => {
    if (!node.isConnected) return clearInterval(id);
    try { fn(); } catch (e) { clearInterval(id); }
  }, ms);
  return id;
}

function nervBuildMonitor() {
  const root = document.createElement("div");
  root.className = "nerv-mon";
  root.innerHTML = `
    <div class="nerv-mon-top">
      <div>
        <div class="nerv-mon-kicker">NERV · СЛУЖБА НАБЛЮДЕНИЯ</div>
        <div class="nerv-mon-title">МОНИТОР СИНХРОНИЗАЦИИ</div>
        <div class="nerv-mon-desc">Телеметрия каналов, поля и узлов. Значения обновляются в реальном времени.</div>
      </div>
      <div class="nerv-mon-tags">
        <span class="nerv-tag">КАНАЛ 07</span>
        <span class="nerv-tag nerv-tag--hot">МАГИ 01</span>
      </div>
    </div>

    <div class="nerv-alerts">
      <div class="nerv-alert" data-variant="warning">
        <div class="nerv-alert-rail"></div>
        <div class="nerv-alert-body">
          <div class="nerv-alert-head">
            <span class="nerv-alert-label">ПРЕДУПРЕЖДЕНИЕ</span>
            <span class="nerv-alert-title">ОБНАРУЖЕН СИГНАЛ УЗЛА 07</span>
          </div>
          <div class="nerv-alert-desc">Носитель приближается к сектору наблюдения. Уровень угрозы — умеренный.</div>
        </div>
      </div>
      <div class="nerv-alert" data-variant="emergency">
        <div class="nerv-alert-rail nerv-alert-hazard"></div>
        <div class="nerv-alert-body">
          <div class="nerv-alert-head">
            <span class="nerv-alert-label">ТРЕВОГА</span>
            <span class="nerv-alert-title">ЩИТ А-Т ПОЛЕ: НЕСТАБИЛЬНО</span>
          </div>
          <div class="nerv-alert-desc">Критический узел потерял связь с ядром. Перевести канал в аварийный режим?</div>
        </div>
      </div>
    </div>

    <div class="nerv-tiles">
      <div class="nerv-tile">
        <div class="nerv-tile-k">СИНХРОНИЗАЦИЯ</div>
        <div class="nerv-tile-v"><span data-sync>87.4</span><small>%</small></div>
        <div class="nerv-tile-bar"><i data-syncbar style="width:87%"></i></div>
      </div>
      <div class="nerv-tile">
        <div class="nerv-tile-k">ЗАДЕРЖКА КАНАЛА</div>
        <div class="nerv-tile-v"><span data-lat>14</span><small>мс</small></div>
        <div class="nerv-tile-bar"><i data-latbar style="width:28%"></i></div>
      </div>
      <div class="nerv-tile">
        <div class="nerv-tile-k">АКТИВНЫЕ УЗЛЫ</div>
        <div class="nerv-tile-v"><span>12</span><small>/ 12</small></div>
        <div class="nerv-tile-bar"><i style="width:100%"></i></div>
      </div>
      <div class="nerv-tile">
        <div class="nerv-tile-k">ВРЕМЯ СИСТЕМЫ</div>
        <div class="nerv-tile-v"><span data-clock>00:00:00</span></div>
        <div class="nerv-tile-bar"><i data-clockbar style="width:50%"></i></div>
      </div>
    </div>

    <div class="nerv-grid">
      <div class="nerv-card nerv-card--wide">
        <div class="nerv-card-head"><span class="nerv-card-title">ШЕСТИУГОЛЬНОЕ ПОЛЕ</span><span class="nerv-card-meta">СЕКТОР 07-А</span></div>
        <div class="nerv-hex" data-hex></div>
      </div>

      <div class="nerv-card">
        <div class="nerv-card-head"><span class="nerv-card-title">ОБРАТНЫЙ ОТСЧЁТ</span><span class="nerv-card-meta">ДО КАЛИБРОВКИ</span></div>
        <div class="nerv-cd" data-cd>00:59</div>
        <div class="nerv-cd-bar"><i data-cdbar style="width:100%"></i></div>
      </div>

      <div class="nerv-card">
        <div class="nerv-card-head"><span class="nerv-card-title">УРОВНИ СИГНАЛА</span><span class="nerv-card-meta">16 КАНАЛОВ</span></div>
        <div class="nerv-levels" data-levels></div>
      </div>

      <div class="nerv-card nerv-card--wide">
        <div class="nerv-card-head"><span class="nerv-card-title">КАРТА СИСТЕМЫ</span><span class="nerv-card-meta">СОЕДИНЕНИЯ ПОД НАГРУЗКОЙ</span></div>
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
          <g class="nerv-map-node">
            <rect x="28" y="32" width="90" height="32" />
            <text x="73" y="52">УЗЕЛ 01</text>
          </g>
          <g class="nerv-map-node">
            <rect x="205" y="32" width="90" height="32" />
            <text x="250" y="52">ЯДРО</text>
          </g>
          <g class="nerv-map-node is-red">
            <rect x="337" y="32" width="90" height="32" />
            <text x="382" y="52">УЗЕЛ 07</text>
          </g>
          <g class="nerv-map-node">
            <rect x="205" y="112" width="90" height="32" />
            <text x="250" y="132">ШЛЮЗ 02</text>
          </g>
          <g class="nerv-map-node">
            <rect x="469" y="32" width="90" height="32" />
            <text x="514" y="52">АРХИВ</text>
          </g>
          <g class="nerv-map-node">
            <rect x="469" y="112" width="90" height="32" />
            <text x="514" y="132">ТЕРМИНАЛ</text>
          </g>
        </svg>
      </div>

      <div class="nerv-card nerv-card--wide">
        <div class="nerv-card-head"><span class="nerv-card-title">ОСЦИЛЛОГРАФ</span><span class="nerv-card-meta">КАНАЛ 07 · 60 ГЦ</span></div>
        <svg class="nerv-scope" viewBox="0 0 640 110" preserveAspectRatio="none" aria-hidden="true">
          <g class="nerv-scope-grid">
            <path d="M0 27.5 H640 M0 55 H640 M0 82.5 H640 M160 0 V110 M320 0 V110 M480 0 V110" />
          </g>
          <polyline data-scope points="" />
        </svg>
      </div>
    </div>

    <div class="nerv-strips" aria-hidden="true"><i></i><i></i></div>
  `;

  // --- hex field -----------------------------------------------------------
  try {
    const host = root.querySelector("[data-hex]");
    const cols = 16, rows = 5, r = 15, w = Math.sqrt(3) * r, h = 1.5 * r;
    const svgW = cols * w + w / 2 + 8, svgH = rows * h + r / 2 + 10;
    let cells = "";
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const cx = 6 + w / 2 + col * w + (row % 2 ? w / 2 : 0);
        const cy = 6 + r + row * h;
        const pts = [];
        for (let k = 0; k < 6; k++) {
          const a = (Math.PI / 180) * (60 * k + 30);
          pts.push((cx + r * Math.cos(a)).toFixed(1) + "," + (cy + r * Math.sin(a)).toFixed(1));
        }
        const n = (row * 31 + col * 17) % 23;
        const hot = n === 0 || n === 5 || n === 11;
        const red = n === 9;
        const style = `animation-delay:-${((row * 13 + col * 7) % 40) / 10}s`;
        cells += `<polygon class="nerv-hex-cell${hot ? " is-hot" : ""}${red ? " is-red" : ""}" points="${pts.join(" ")}" style="${style}" />`;
      }
    }
    host.innerHTML = `<svg viewBox="0 0 ${svgW.toFixed(0)} ${svgH.toFixed(0)}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${cells}</svg>`;
  } catch (e) {}

  // --- levels --------------------------------------------------------------
  try {
    const host = root.querySelector("[data-levels]");
    let bars = "";
    for (let i = 0; i < 16; i++) {
      const h0 = 22 + ((i * 37) % 68);
      const d = (0.9 + ((i * 7) % 9) / 10).toFixed(1);
      const dl = (-((i * 11) % 13) / 10).toFixed(1);
      bars += `<i style="--h:${h0}%;--d:${d}s;--dl:${dl}s"></i>`;
    }
    host.innerHTML = bars;
  } catch (e) {}

  // --- live values ---------------------------------------------------------
  const sync = root.querySelector("[data-sync]");
  const syncbar = root.querySelector("[data-syncbar]");
  const lat = root.querySelector("[data-lat]");
  const latbar = root.querySelector("[data-latbar]");
  const clock = root.querySelector("[data-clock]");
  const clockbar = root.querySelector("[data-clockbar]");
  nervTicker(root, 1400, () => {
    if (sync) {
      const v = (84 + Math.random() * 6).toFixed(1);
      sync.textContent = v;
      if (syncbar) syncbar.style.width = v + "%";
    }
    if (lat) {
      const v = Math.round(11 + Math.random() * 8);
      lat.textContent = String(v);
      if (latbar) latbar.style.width = Math.min(100, v * 2.2) + "%";
    }
  });
  nervTicker(root, 1000, () => {
    const d = new Date();
    const p = (n) => String(n).padStart(2, "0");
    if (clock) clock.textContent = p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds());
    if (clockbar) clockbar.style.width = ((d.getSeconds() / 59) * 100).toFixed(0) + "%";
  });

  // --- countdown -----------------------------------------------------------
  try {
    const cd = root.querySelector("[data-cd]");
    const bar = root.querySelector("[data-cdbar]");
    let left = 59;
    const paint = () => {
      cd.textContent = "00:" + String(left).padStart(2, "0");
      if (bar) bar.style.width = ((left / 59) * 100).toFixed(1) + "%";
    };
    paint();
    nervTicker(root, 1000, () => { left = left <= 0 ? 59 : left - 1; paint(); });
  } catch (e) {}

  // --- scope ---------------------------------------------------------------
  try {
    const line = root.querySelector("[data-scope]");
    let t = 0;
    const pts = [];
    for (let i = 0; i <= 160; i++) pts.push([i * 4, 55]);
    const draw = () => {
      t += 0.22;
      for (let i = 0; i < pts.length; i++) {
        const x = i * 4;
        const y = 55 + Math.sin(i * 0.11 + t) * 26 * Math.sin(i * 0.021 + t * 0.3) + Math.sin(i * 0.47 + t * 2.1) * 4;
        pts[i][1] = Math.max(4, Math.min(106, y));
      }
      line.setAttribute("points", pts.map((p) => p[0] + "," + p[1].toFixed(1)).join(" "));
    };
    draw();
    nervTicker(root, 90, draw);
  } catch (e) {}

  return root;
}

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
