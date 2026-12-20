// M+ Mirror – web interface
"use strict";

// Maschine color numbers → RGB as the Maschine+ shows them on its displays.
// Measured from screenshots (Maschine+ 2.4.0): 0, 1, 3, 6, 8, 10. The others are
// estimated between these values (order of the 16 Maschine colors: red, orange,
// light orange, warm yellow, yellow, lime, green, mint, cyan, turquoise, blue,
// plum, violet, purple, magenta, fuchsia).
const PALETTE = {
  0: "#ff001e",  /* measured */  1: "#fe3b13",  /* measured */
  2: "#ff7a0a",  3: "#ffb900",  /* measured */  4: "#ffe600",
  5: "#a0ff1a",  6: "#26ff26",  /* measured */  7: "#00f08c",
  8: "#00b4e9",  /* measured */  9: "#0090f6",
  10: "#0047fe", /* measured */  11: "#4a3cff", 12: "#7a2cff",
  13: "#b020ff", 14: "#ff1ae6", 15: "#ff1a7a", 16: "#ffffff",
};
const colorOf = (i) => PALETTE[i] ?? "#9a9a9a";
const $ = (id) => document.getElementById(id);

// Requests that change something carry JSON and our own header (the server refuses others).
const post = (url, body = {}) => fetch(url, {
  method: "POST",
  headers: { "Content-Type": "application/json", "X-MPlus-Mirror": "1" },
  body: JSON.stringify(body),
});

// ---------- Languages ----------
let LANG = null, DICT = {}, EN = {};
function t(key, params = {}) {
  const str = DICT[key] ?? EN[key] ?? key;
  return str.replace(/\{(\w+)\}/g, (m, k) => (params[k] !== undefined ? String(params[k]) : m));
}
async function setLang(code) {
  if (!code || code === LANG) return;
  const load = async (c) => { try { return await (await fetch(`/i18n/${c}.json`)).json(); } catch { return {}; } };
  if (!EN._name) EN = await load("en");
  DICT = code === "en" ? EN : await load(code);
  LANG = code;
  document.documentElement.lang = code;
  for (const el of document.querySelectorAll("[data-i18n]")) el.textContent = t(el.dataset.i18n);
  for (const el of document.querySelectorAll("[data-i18n-title]")) el.title = t(el.dataset.i18nTitle);
  if (appliedView) $("btnView").textContent = appliedView === "displays" ? t("btn.viewFull") : t("btn.viewDisplays");
  $("btnPause").textContent = paused ? t("btn.resume") : t("btn.pause");
  if (lastDevice) renderDevice(lastDevice);
  if (current) renderStatus(current, true);
}
const num1 = (x) => x.toLocaleString(LANG || "en", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const num2 = (x) => x.toLocaleString(LANG || "en", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// ---------- Hardware-style colors ----------
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (a) => "#" + a.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
const mix = (a, b, t) => { const A = hex(a), B = hex(b); return toHex(A.map((v, i) => v + (B[i] - v) * t)); };

// Backlit rubber pad: brighter in the middle, darker at the edges, slightly desaturated.
// level: 1 = selected/bright, ~0.75 = normal, ~0.35 = muted
function litBackground(color, level) {
  const base = mix(color, "#8a8a8a", 0.2);              // a little less garish
  const dim = (c) => mix(c, "#000000", 1 - level);
  return `radial-gradient(ellipse at 50% 42%, ${dim(mix(base, "#ffffff", 0.35))} 0%, ${dim(base)} 40%, ${dim(mix(base, "#000000", 0.5))} 100%)`;
}
function emptyBackground(color) {
  return `radial-gradient(ellipse at 50% 45%, ${mix("#2a2b2f", color, 0.18)}, #1c1d20 80%)`;
}

// ---------- Buttons whose state is available ----------
// Other buttons (CHANNEL … MACRO, SOLO/MUTE mode, metronome etc.) are not provided
// by the MCP server, so they are hidden.
// ---------- Detection on the display ----------
// Some states are not provided by the MCP server but can be seen on the display.
// The label at the top left is compared with a template as a black/white mask
// (independent of whether the button is drawn light or dark).
const ui = { step: false };
const chordsOn = (d) => !!(d.scale && d.scale.chord_mode && d.scale.chord_mode !== "Off");
const LABEL_TEMPLATES = {
  // "STEP MODE", left display, x 4–115, y 6–23 (captured on Maschine+ 2.4.0)
  step: { x: 4, y: 6, w: 112, h: 18, bits: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAH5/v9/BwcPh+H+AAAAA/n+/3+Hhz/H+f4AAAADDDDAYYePOOYdgAAAAAOAMMBhh48wZh2AAAAAAfAw/mOG23BmDfwAAAAA/DD+fwbbcGYN/AAAAAAcMMB8BtswZh2AAAAAAwwwwGAGczBmHYAAAAADnDD/YAZzPef5/gAAAAH4MP9gBnMfx/H+AAAAAAAAAAAAAAIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" },
};
for (const tpl of Object.values(LABEL_TEMPLATES)) {
  const bytes = Uint8Array.from(atob(tpl.bits), (c) => c.charCodeAt(0));
  tpl.mask = new Uint8Array(tpl.w * tpl.h).map((_, i) => (bytes[i >> 3] >> (7 - (i & 7))) & 1);
}
const probe = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
function labelMatches(bmp, tpl) {
  probe.canvas.width = tpl.w; probe.canvas.height = tpl.h;
  probe.drawImage(bmp, tpl.x, tpl.y, tpl.w, tpl.h, 0, 0, tpl.w, tpl.h);
  const px = probe.getImageData(0, 0, tpl.w, tpl.h).data;
  const lum = new Float32Array(tpl.w * tpl.h);
  for (let i = 0; i < lum.length; i++) lum[i] = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];
  const sorted = Float32Array.from(lum).sort();
  const bg = sorted[sorted.length >> 1];
  let diff = 0;
  for (let i = 0; i < lum.length; i++) if ((Math.abs(lum[i] - bg) > 50 ? 1 : 0) !== tpl.mask[i]) diff++;
  return diff / lum.length < 0.05;   // same label: ~0 %, other labels: over 20 %
}

const KEYS = {
  zTransport: [
    { l: "RESTART", s: "Loop", state: (d) => d.transport && (d.transport.loop_active ? "loop" : false),
      src: "src.loop" },
    { l: "PLAY", state: (d) => d.transport && (d.transport.playing ? "play" : false), src: "src.play" },
    { l: "REC", s: "Count In", state: (d) => d.transport && (d.transport.recording ? "rec" : false), src: "src.rec" },
  ],
  zPerf: [
    { l: "LOCK", s: "Snapshot", state: (d) => d.perform && (d.perform.snapshot_lock ? "on" : false),
      src: "src.lock" },
  ],
  // The pad modes are mutually exclusive. Internally CHORDS is a keyboard mode with an
  // active chord mode; STEP is detected on the display ("STEP MODE" at the top left).
  zPadModes: [
    { l: "PAD MODE", state: (d) => d.notes && (!ui.step && !d.notes.keyboard_mode ? "on" : false), src: "src.padMode" },
    { l: "KEYBOARD", state: (d) => d.notes && d.scale && (!ui.step && d.notes.keyboard_mode && !chordsOn(d) ? "on" : false), src: "src.keyboard" },
    { l: "CHORDS", state: (d) => d.notes && d.scale && (!ui.step && d.notes.keyboard_mode && chordsOn(d) ? "on" : false), src: "src.chords" },
    { l: "STEP", state: () => (ui.step ? "on" : false), src: "src.step" },
  ],
};
const keyEls = [];
for (const [zone, list] of Object.entries(KEYS)) {
  for (const k of list) {
    const el = document.createElement("div");
    el.className = "btn";
    el.innerHTML = `<span>${k.l}</span>${k.s ? `<span class="sh">${k.s}</span>` : ""}`;
    $(zone).appendChild(el);
    keyEls.push({ el, k });
  }
}

const groupEls = [];
for (let i = 0; i < 8; i++) {
  const el = document.createElement("div");
  el.className = "btn gbtn";
  el.innerHTML = `<span>${"ABCDEFGH"[i]}</span><small></small>`;
  $("zGroups").appendChild(el);
  groupEls.push(el);
}

// Pads: pad 1 bottom left, pad 16 top right (as on the device)
const PAD_ORDER = [12, 13, 14, 15, 8, 9, 10, 11, 4, 5, 6, 7, 0, 1, 2, 3];
const padEls = [];
for (const idx of PAD_ORDER) {
  const el = document.createElement("div");
  el.className = "pad empty";
  el.innerHTML = `<span class="n">${idx + 1}</span><span class="name"></span>`;
  $("pads").appendChild(el);
  padEls[idx] = el;
}

function renderKeys(d) {
  if (!d) return;
  for (const { el, k } of keyEls) {
    const st = k.state(d);
    const cls = "btn" + (st ? " " + st : "");
    if (el.className !== cls) el.className = cls;
    el.title = `${k.l}${k.s ? ` [${t("key.shift", { s: k.s })}]` : ""}\n${st === undefined || st === null ? t("key.noData") : t("key.source", { src: t(k.src) })}`;
  }
}
let lastDevice = null;
function renderDevice(d) {
  lastDevice = d;
  const p = d.project, tr = d.transport;
  $("project").textContent = p ? (p.name || "–") + (p.modified ? " *" : "") : "–";
  $("project").title = p ? (p.file || t("project.notSaved")) + (p.modified ? "\n" + t("project.modified") : "") : "";
  $("bpm").textContent = tr?.tempo != null ? num2(tr.tempo) : (p?.tempo != null ? num2(p.tempo) : "–");
  const cpu = d.performance?.cpu_load_percent;
  $("cpu").textContent = cpu != null ? Math.round(cpu) + " %" : "–";
  const ov = d.performance?.audio_overload_count;
  $("cpu").parentElement.title = ov != null ? t("chip.cpuTitle", { n: ov }) : "";

  const sc = d.scale;
  $("chipScale").hidden = !(sc && sc.enabled);
  if (sc && sc.enabled) $("chipScale").textContent = `${sc.root_note} ${sc.scale}${sc.chord_mode && sc.chord_mode !== "Off" ? " · " + sc.chord_mode : ""}`;
  $("chipLink").hidden = !(d.system && d.system.link_enabled);
  if (d.system) $("chipLink").title = d.system.link_active ? t("chip.linkActive") : t("chip.linkOn");
  $("chipView").hidden = !d.arranger;
  if (d.arranger) $("chipView").textContent = d.arranger.view === "timeline" ? t("chip.song") : t("chip.ideas");

  renderKeys(d);

  // Groups
  const groups = d.groups || [];
  const fi = d.focusedGroup?.index ?? 0;
  const bank = Math.floor(fi / 8);
  $("bank").textContent = groups.length > 8 ? t("bank", { n: bank + 1, total: Math.ceil(groups.length / 8) }) : "";
  for (let i = 0; i < 8; i++) {
    const g = groups[bank * 8 + i];
    const el = groupEls[i];
    el.className = "btn gbtn" + (g ? " has" : "") + (g?.focused ? " focused" : "");
    el.style.background = g ? litBackground(colorOf(g.color), g.focused ? 1 : g.muted ? 0.35 : 0.72) : "";
    el.querySelector("small").textContent = g ? g.name : "";
    el.title = g ? t("group.tip", { name: g.name, color: g.color, count: g.sound_count, muted: g.muted ? t("muted") : "" }) : t("group.none");
  }
  $("groupName").textContent = d.focusedGroup ? "· " + d.focusedGroup.name : "";

  // Pads
  const sounds = d.sounds || [];
  for (let i = 0; i < 16; i++) {
    const s = sounds.find((x) => x.index === i);
    const el = padEls[i];
    const empty = !s || !(s.modules && s.modules.length);
    el.className = "pad" + (empty ? " empty" : "") + (s?.focused ? " focused" : "");
    const c = s ? colorOf(s.color) : null;
    el.style.background = !c ? "" : empty ? emptyBackground(c) : litBackground(c, s.focused ? 1 : s.muted ? 0.35 : 0.75);
    el.querySelector(".name").textContent = s ? s.name : "";
    el.title = s ? t("pad.tip", { name: s.name, color: s.color, muted: s.muted ? t("muted") : "", content: empty ? t("empty") : "\n" + s.modules.map((m) => m.name || m).join(" → ") }) : "";
  }
}

// ---------- Fit to the window size ----------
function fit() {
  const st = $("stage"), dev = $("device");
  const W = st.clientWidth, H = st.clientHeight;
  const dw = dev.offsetWidth, dh = dev.offsetHeight;
  if (!dw || !dh) return;
  const s = Math.max(0.2, Math.min((W - 20) / dw, (H - 16) / dh));
  const x = (W - dw * s) / 2, y = Math.max(8, (H - dh * s) / 2);
  dev.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
}
new ResizeObserver(fit).observe($("stage"));
new ResizeObserver(fit).observe($("device"));
window.addEventListener("resize", fit);

// ---------- Displays: double buffer with crossfade ----------
let fadeMs = 150, lastFrame = 0, lastBlob = null, ended = false, z = 1;
const screens = ["screenL", "screenR"].map((id, i) => ({ sx: i * 480, cv: [...$(id).querySelectorAll("canvas")], next: 0 }));

function showFrame(bmp) {
  for (const s of screens) {
    const cv = s.cv[s.next];               // the canvas currently underneath
    s.next = 1 - s.next;
    cv.getContext("2d").drawImage(bmp, s.sx, 0, 480, 272, 0, 0, 480, 272);
    cv.style.transition = "none";
    cv.style.opacity = "0";
    cv.style.zIndex = String(++z);
    void cv.offsetWidth;                   // force a reflow so the fade starts
    // never fade longer than ~80 % of the poll interval, or images blur into each other
    const f = Math.min(fadeMs, Math.round((current?.settings?.screenshotIntervalMs ?? 1000) * 0.8));
    cv.style.transition = f > 0 ? `opacity ${f}ms ease-out` : "none";
    cv.style.opacity = "1";
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function frameLoop() {
  while (!ended) {
    try {
      const r = await fetch(`/api/frame?after=${lastFrame}`);
      if (r.status === 204) continue;                  // no new image within 1.5 s
      if (!r.ok) { await sleep(1000); continue; }
      const ts = Number(r.headers.get("X-Frame-Time"));
      const blob = await r.blob();
      const bmp = await createImageBitmap(blob);
      showFrame(bmp);
      const step = labelMatches(bmp, LABEL_TEMPLATES.step);
      if (step !== ui.step) { ui.step = step; renderKeys(lastDevice); }
      bmp.close?.();
      lastBlob = blob;
      lastFrame = ts;
    } catch { await sleep(1000); }
  }
}

// ---------- State ----------
let lastState = 0, paused = false, current = null;
async function stateLoop() {
  while (!ended) {
    try {
      const st = await (await fetch(`/api/state?after=${lastState}`)).json();   // waits up to 1 s for changes
      current = st;
      paused = st.paused;
      fadeMs = st.settings.fadeMs ?? 150;
      if (Date.now() - viewChangedAt > 1500) applyView(st.settings.view);
      await setLang(st.settings.lang || "en");
      $("ver").textContent = "v" + st.version;
      const up = $("update");
      if (st.update) {
        up.href = st.update.url;
        up.textContent = t("btn.update", { v: st.update.version });
        up.title = t("title.update", { v: st.update.version });
      }
      up.hidden = !st.update;
      $("btnPause").textContent = paused ? t("btn.resume") : t("btn.pause");
      $("dot").className = "dot " + (st.status.connected ? "ok" : st.status.error ? "err" : "");
      if (st.status.stateTime && st.status.stateTime !== lastState) {
        renderDevice(st.device);
        lastState = st.status.stateTime;
      }
      renderStatus(st);
    } catch {
      $("dot").className = "dot err";
      renderStatus(null);
      await sleep(1000);
    }
  }
}

// ---------- View: everything or displays only ----------
let appliedView = null, viewChangedAt = 0;
function applyView(v) {
  v = v === "displays" ? "displays" : "full";
  if (v === appliedView) return;
  appliedView = v;
  $("device").classList.toggle("displays-only", v === "displays");
  $("btnView").textContent = v === "displays" ? t("btn.viewFull") : t("btn.viewDisplays");
  fit();
}
async function toggleView() {
  const v = appliedView === "displays" ? "full" : "displays";
  viewChangedAt = Date.now();
  applyView(v);                                   // switch at once …
  try { await post("/api/settings", { view: v }); } catch {} // … and remember it
}
$("btnView").onclick = toggleView;

// ---------- Status line ----------
// Only changed values are updated, and nothing is updated while text in it is
// selected, so it can be selected and copied.
const setText = (el, v) => { if (el.textContent !== v) el.textContent = v; };
const fmtMs = (ms) => (ms == null ? "–" : `${ms} ms`);
const msClass = (ms) => (ms == null ? "" : ms < 100 ? "good" : ms < 300 ? "warn" : "bad");
function selectionInStatus() {
  const sel = window.getSelection();
  return sel && !sel.isCollapsed && sel.rangeCount > 0 && $("statusbar").contains(sel.getRangeAt(0).commonAncestorContainer);
}
function renderStatus(st, force) {
  if (!force && selectionInStatus()) return;
  const sb = $("statusbar");
  let cls = "statusbar", state;
  if (!st) { cls += " err"; state = t("status.notRunning"); }
  else if (st.paused) { cls += " paused"; state = t("status.paused"); }
  else if (st.status.error) { cls += " err"; state = st.status.error; }
  else if (st.status.connected) { cls += " live"; state = t("status.live"); }
  else { state = t("status.connecting"); }
  if (sb.className !== cls) sb.className = cls;
  setText($("sbState"), state);
  setText($("sbUrl"), st ? st.url : "");
  if (st) {
    const s = st.status;
    for (const [id, ms] of [["sbDisp", s.frameMs], ["sbPads", s.padsMs], ["sbInfo", s.infoMs]]) {
      setText($(id), fmtMs(ms));
      const c = msClass(ms);
      if ($(id).className !== c) $(id).className = c;
    }
    const age = s.checkTime ? t("status.ageValue", { s: num1((Date.now() - s.checkTime) / 1000) }) : "–";
    setText($("sbAge"), age);
  }
}

// ---------- Actions ----------
function saveShot() {
  if (!lastBlob) return;
  const d = new Date(lastFrame), p = (n) => String(n).padStart(2, "0");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(lastBlob);
  a.download = `maschine-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.png`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
$("btnSave").onclick = saveShot;
$("btnPause").onclick = async () => { await post("/api/pause"); };
$("btnExit").onclick = async () => {
  if (!confirm(t("confirm.exit"))) return;
  ended = true;
  try { await post("/api/shutdown"); } catch {}
  $("ended").hidden = false;
  $("dot").className = "dot";
  setTimeout(() => window.close(), 400); // works in the app window, usually not in a browser tab
};
document.addEventListener("keydown", (e) => {
  if ($("dlg").open || ended) return;
  if (e.key === "s" || e.key === "S") saveShot();
  if (e.key === " ") { e.preventDefault(); $("btnPause").click(); }
  if (e.key === "v" || e.key === "V") toggleView();
});

// ---------- Settings ----------
const form = $("form");
const fields = ["host", "port", "lang", "view", "screenshotIntervalMs", "fadeMs", "padsIntervalMs", "infoIntervalMs", "uiPort", "openWindow", "updateCheck"];
const formData = () => Object.fromEntries(fields.map((k) => [k, form.elements[k].value]));
function updatePreview() {
  const v = formData();
  const p = current?.settings?.path || "/mcp";   // fixed path (NI: /mcp), only changeable in settings.json
  $("urlPreview").textContent = `http://${v.host}:${v.port}${p}`;
}
form.addEventListener("input", updatePreview);

$("btnSettings").onclick = () => {
  if (!current) return;
  const sel = $("langSelect");
  sel.innerHTML = "";
  for (const [code, name] of Object.entries(current.languages || { en: "English" })) sel.add(new Option(name, code));
  for (const k of fields) form.elements[k].value = current.settings[k] ?? "";
  $("aboutText").textContent = t("about.text", { v: "v" + current.version });
  $("logPath").textContent = current.about?.logFile || "–";
  $("helpResult").textContent = ""; $("helpResult").className = "test";
  const q = new URLSearchParams({ template: "bug_report.yml", version: current.version, os: current.about?.system || "", browser: navigator.userAgent });
  $("linkIssue").href = "https://github.com/DeLo1585/maschine-plus-mirror/issues/new?" + q.toString();
  $("testResult").textContent = ""; $("testResult").className = "test";
  updatePreview();
  $("dlg").showModal();
};
$("btnCancel").onclick = () => $("dlg").close();

// Copies a problem report (versions, settings, last log lines, without IP addresses) to the clipboard
$("btnReport").onclick = async () => {
  const hr = $("helpResult");
  try {
    const text = (await (await fetch("/api/report")).text()) + `\n- Browser: ${navigator.userAgent}\n`;
    try {
      await navigator.clipboard.writeText(text);
    } catch {   // older browsers: copy through a hidden text field
      const ta = document.createElement("textarea");
      ta.value = text; document.body.appendChild(ta); ta.select();
      const ok = document.execCommand("copy"); ta.remove();
      if (!ok) throw new Error("copy");
    }
    hr.className = "test ok"; hr.textContent = t("help.copied");
  } catch {
    hr.className = "test err"; hr.textContent = t("help.copyFailed");
  }
};

$("btnTest").onclick = async () => {
  const tr = $("testResult");
  tr.className = "test"; tr.textContent = t("settings.testing");
  try {
    const r = await (await post("/api/test", formData())).json();
    if (r.ok) {
      tr.className = "test ok";
      tr.textContent = t("settings.testOk", { ms: r.ms, product: r.app?.product ?? "Maschine", version: r.app?.version ?? "", standalone: r.app?.standalone ? t("settings.standalone") : "" });
    } else { tr.className = "test err"; tr.textContent = t("settings.testFail", { error: r.error }); }
  } catch (e) { tr.className = "test err"; tr.textContent = t("settings.error", { error: e.message }); }
};

$("btnStore").onclick = async () => {
  const tr = $("testResult");
  const r = await (await post("/api/settings", formData())).json();
  if (!r.ok) { tr.className = "test err"; tr.textContent = r.error; return; }
  $("dlg").close();
  await setLang(r.settings.lang);
  if (r.restartNeeded) alert(t("settings.portRestart", { port: r.settings.uiPort }));
};

fit();
frameLoop();
stateLoop();
