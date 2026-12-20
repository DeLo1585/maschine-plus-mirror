// M+ Mirror – mirrors the displays, pads and buttons of a Maschine+ through its MCP server.
// Read-only: it never changes anything on the Maschine (see READ_ONLY_TOOLS in src/mcp.mjs).
// Start: node server.mjs   Quit: Ctrl+C or the Quit button.
// Unofficial, free and non-commercial. Not affiliated with, endorsed or supported by Native Instruments.
// Native Instruments, Maschine and Maschine+ are trademarks of their respective owners.

import http from "node:http";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { McpClient, buildUrl } from "./src/mcp.mjs";
import { translator, languages } from "./src/i18n.mjs";
import { fetchLatest, isNewer } from "./src/update.mjs";
import { createLog } from "./src/log.mjs";
import os from "node:os";
import util from "node:util";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).version;
const SETTINGS_FILE = path.join(ROOT, "settings.json");
const PUBLIC = path.join(ROOT, "public");

// Everything shown in the console also goes into mplus-mirror.log (see src/log.mjs).
const logFile = createLog(ROOT);
const consoleLog = console.log;
console.log = (...args) => { consoleLog(...args); logFile.write(util.format(...args)); };
logFile.write(`---- M+ Mirror ${VERSION} started – ${os.type()} ${os.release()} (${process.platform} ${process.arch}), Node.js ${process.version}`);
process.on("uncaughtException", (err) => {
  logFile.write(`Crash: ${err?.stack || err}`);
  console.error(err);
  process.exit(1);
});

const DEFAULTS = {
  host: "maschine-plus.local",
  port: 3019,
  path: "/mcp",
  screenshotIntervalMs: 1000,
  padsIntervalMs: 250,   // fast loop: pads, groups, transport, pad modes
  infoIntervalMs: 2000,  // slow loop: project, CPU, lock, Ideas/Song
  fadeMs: 150,           // crossfade between two display images (0 = off)
  view: "full",          // full = displays + pads/buttons, displays = displays only
  uiPort: 8765,
  lang: "en",            // language of interface, messages and console (see public/i18n)
  openWindow: "browser", // browser = tab in the default browser, app = own window (Edge/Chrome), none = open nothing
  updateCheck: true,     // ask GitHub once a day whether a newer version exists (src/update.mjs)
};

// Lower limits keep the load on the Maschine reasonable (see also MAX_PARALLEL in src/mcp.mjs).
const MIN_SCREENSHOT_MS = 200;
const MIN_PADS_MS = 200;

// ---------- Settings ----------

let settings = { ...DEFAULTS };
const t = translator(() => settings.lang);
const LANGS = languages();

// Checks the given fields against `base`. Returns the merged settings and a list of errors.
function validateSettings(input, base = settings) {
  const s = { ...base };
  const errors = [];
  if (input.host !== undefined) {
    const h = String(input.host).trim();
    if (!/^[A-Za-z0-9.\-]{1,253}$/.test(h)) errors.push(t("val.host"));
    else s.host = h;
  }
  if (input.port !== undefined) {
    const p = Number(input.port);
    if (!Number.isInteger(p) || p < 1 || p > 65535) errors.push(t("val.port"));
    else s.port = p;
  }
  if (input.path !== undefined) {
    let p = String(input.path).trim() || "/mcp";
    if (!p.startsWith("/")) p = "/" + p;
    if (!/^\/[A-Za-z0-9._~\-\/]{0,200}$/.test(p)) errors.push(t("val.path"));
    else s.path = p;
  }
  const num = (key, min, max, label) => {
    if (input[key] === undefined) return;
    const v = Number(input[key]);
    if (!Number.isFinite(v) || v < min || v > max) errors.push(t("val.range", { label: t(label), min, max }));
    else s[key] = Math.round(v);
  };
  num("screenshotIntervalMs", MIN_SCREENSHOT_MS, 60000, "lbl.screenshot");
  num("padsIntervalMs", MIN_PADS_MS, 60000, "lbl.pads");
  num("infoIntervalMs", 500, 60000, "lbl.info");
  num("fadeMs", 0, 1000, "lbl.fade");
  if (input.uiPort !== undefined) {
    const p = Number(input.uiPort);
    if (!Number.isInteger(p) || p < 1024 || p > 65535) errors.push(t("val.uiPort"));
    else s.uiPort = p;
  }
  if (input.lang !== undefined) {
    if (!LANGS[input.lang]) errors.push(t("val.lang", { list: Object.keys(LANGS).join(", ") }));
    else s.lang = input.lang;
  }
  if (input.view !== undefined) {
    if (!["full", "displays"].includes(input.view)) errors.push(t("val.view"));
    else s.view = input.view;
  }
  if (input.openWindow !== undefined) {
    if (!["app", "browser", "none"].includes(input.openWindow)) errors.push(t("val.openWindow"));
    else s.openWindow = input.openWindow;
  }
  if (input.updateCheck !== undefined) {
    if (input.updateCheck === true || input.updateCheck === "true") s.updateCheck = true;
    else if (input.updateCheck === false || input.updateCheck === "false") s.updateCheck = false;
    else errors.push(t("val.updateCheck"));
  }
  return { s, errors };
}

// Loads settings.json and checks every field like an entry in the settings dialog.
// Invalid or unknown fields fall back to the default and are reported in the console.
function loadSettings() {
  let raw = {};
  try {
    raw = JSON.parse(fs.readFileSync(SETTINGS_FILE, "utf8"));
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) raw = {};
  } catch (err) {
    if (err.code !== "ENOENT") console.log(t("log.badSettingsFile"));
    return { ...DEFAULTS };
  }
  // older versions had a single "stateIntervalMs"
  if (raw.stateIntervalMs !== undefined && raw.infoIntervalMs === undefined) raw.infoIntervalMs = raw.stateIntervalMs;
  delete raw.stateIntervalMs;
  // apply the language first, so the following messages are already translated
  let s = { ...DEFAULTS };
  if (raw.lang !== undefined && LANGS[raw.lang]) s.lang = raw.lang;
  settings = s;
  // intervals below the new minimum (older versions allowed 100 ms) are raised to the minimum
  for (const [key, min] of [["screenshotIntervalMs", MIN_SCREENSHOT_MS], ["padsIntervalMs", MIN_PADS_MS]]) {
    const v = Number(raw[key]);
    if (Number.isFinite(v) && v > 0 && v < min) {
      console.log(t("log.badSetting", { key, value: JSON.stringify(raw[key]), def: min }));
      raw[key] = min;
    }
  }
  for (const key of Object.keys(DEFAULTS)) {
    if (raw[key] === undefined) continue;
    const { s: next, errors } = validateSettings({ [key]: raw[key] }, s);
    if (errors.length) console.log(t("log.badSetting", { key, value: JSON.stringify(raw[key]), def: JSON.stringify(DEFAULTS[key]) }));
    else s = next;
  }
  return s;
}

function saveSettings(s) {
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(s, null, 2) + "\n", "utf8");
}

settings = loadSettings();
saveSettings(settings); // creates the file, or stores new and corrected fields

// ---------- State ----------

let client = newClient();
let reconnectRequested = false;
let paused = false;

const status = {
  connected: false,
  error: null,
  serverInfo: null,
  frameTime: 0,      // when the display image last changed
  checkTime: 0,      // when the display was last polled
  frameMs: 0,
  stateTime: 0,      // when pads/buttons/info last changed
  padsMs: 0,
  infoMs: 0,
};
let frame = null;
const frameWaiters = [];  // pending /api/frame requests
const stateWaiters = [];  // pending /api/state requests
let device = { project: null, transport: null, groups: [], sounds: [], focusedGroup: null, performance: null, notes: null, scale: null, perform: null, arranger: null, system: null };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errText = (err) =>
  err.name === "TimeoutError" ? t("err.timeout")
  : err.cause?.code === "ENOTFOUND" ? t("err.notFound", { host: settings.host })
  : err.cause?.code === "ECONNREFUSED" ? t("err.refused")
  : err.cause?.code ? `${err.message} (${err.cause.code})`
  : err.message;

// ---------- Connection (shared by all loops) ----------

function newClient() {
  const c = new McpClient(buildUrl(settings), {
    onConnect: (info) => { status.serverInfo = info; console.log(t("log.connected", { url: c.url })); },
    onEvent: (text) => logFile.write(`[connection] ${text}`),   // log file only, not the console
  });
  return c;
}

async function ensureConnected() {
  if (reconnectRequested) {
    reconnectRequested = false;
    client = newClient();
    status.connected = false;
  }
  const c = client;
  if (!c.ready) await c.connect();   // parallel loops share one connect (see McpClient.connect)
  return c;
}

let lastLoggedError = null;
function reportOk() {
  status.connected = true;
  if (status.error) console.log(t("log.reconnected"));
  status.error = null;
  lastLoggedError = null;
}
function reportError(err) {
  const msg = errText(err);
  if (msg !== lastLoggedError) console.log(t("log.error"), msg);
  lastLoggedError = msg;
  status.error = msg;
  status.connected = false;
  // the session itself is only restarted by McpClient (expired session or several failures in a row)
}

function publishState(next) {
  const changed = JSON.stringify(next) !== JSON.stringify(device);
  device = next;
  if (changed) {
    status.stateTime = Date.now();
    for (const w of stateWaiters.splice(0)) w();
  }
}

// ---------- Problem report ----------

const ABOUT = {
  system: `${os.type()} ${os.release()} (${process.platform} ${process.arch})`,
  node: process.version,
  logFile: logFile.file,
};

// Text for a bug report: versions, settings and the last log lines, without IP addresses,
// a custom Maschine address or the user's home folder.
async function buildReport() {
  let app = null;
  try { if (client.ready) app = await client.callJson("get_app_info"); } catch { /* not connected */ }
  const s = settings;
  const lines = [
    "### M+ Mirror report",
    `- M+ Mirror: ${VERSION}`,
    `- System: ${ABOUT.system}`,
    `- Node.js: ${ABOUT.node}`,
    `- Maschine: ${app ? `${app.product ?? "?"} ${app.version ?? ""}${app.standalone ? " (standalone)" : ""}` : "not connected"}`,
    `- MCP server: ${status.serverInfo ? `${status.serverInfo.name ?? "?"} ${status.serverInfo.version ?? ""}` : "–"}`,
    `- Connection: ${status.connected ? "connected" : "not connected"}${status.error ? ` – last error: ${status.error}` : ""}`,
    `- Settings: displays ${s.screenshotIntervalMs} ms, pads ${s.padsIntervalMs} ms, info ${s.infoIntervalMs} ms, crossfade ${s.fadeMs} ms, view ${s.view}, language ${s.lang}, open ${s.openWindow}, update check ${s.updateCheck ? "on" : "off"}, address ${s.host === DEFAULTS.host ? DEFAULTS.host : "custom"}, port ${s.port}`,
    "",
    logFile.enabled ? "Last log lines:" : "Log file could not be written.",
    "```",
    ...logFile.tail(150),
    "```",
  ];
  let text = lines.join("\n");
  if (s.host !== DEFAULTS.host) text = text.split(s.host).join("<maschine>");
  text = text.replace(/\b\d{1,3}(\.\d{1,3}){3}\b/g, "x.x.x.x");
  const home = os.homedir();
  if (home && home.length > 3) text = text.split(home).join("~");
  return text;
}

// ---------- Update check (optional, the only connection outside the local network) ----------

let update = null;   // { version, url } when GitHub has a newer release, otherwise null
async function checkUpdate() {
  if (!settings.updateCheck) { update = null; return; }
  try {
    const latest = await fetchLatest(VERSION);
    const next = isNewer(latest.version, VERSION) ? latest : null;
    if (next && next.version !== update?.version) console.log(t("log.update", { v: next.version, url: next.url }));
    update = next;
  } catch {
    // offline, blocked or rate limited: no message, the next check comes in a day
  }
}

// One loop per task. The loops run side by side; each waits for its own request before the next.
async function runLoop(intervalOf, work) {
  while (true) {
    if (paused) { await sleep(200); continue; }
    const start = Date.now();
    try {
      const c = await ensureConnected();
      await work(c);
      reportOk();
    } catch (err) {
      reportError(err);
      await sleep(3000);
      continue;
    }
    await sleep(Math.max(0, intervalOf() - (Date.now() - start)));
  }
}

// 1) Displays
async function displayWork(c) {
  const start = Date.now();
  const png = await c.screenshot();
  const now = Date.now();
  status.checkTime = now;
  status.frameMs = now - start;
  if (!frame || !png.equals(frame)) {   // only announce a new image when it really changed
    frame = png;
    status.frameTime = now;
    for (const w of frameWaiters.splice(0)) w();
  }
}

// 2) Pads, groups, transport, pad modes
async function padsWork(c) {
  const t0 = Date.now();
  const opt = (p) => p.catch(() => null);
  const [transport, g, s, notes, scale] = await Promise.all([
    c.callJson("get_transport"),
    c.callJson("list_groups"),
    c.callJson("list_sounds"),            // without arguments: the focused group
    opt(c.callJson("get_note_settings")),
    opt(c.callJson("get_scale_engine")),  // here because CHORDS depends on it
  ]);
  const groups = g?.groups || [];
  const focused = groups.find((x) => x.focused) || groups[0] || null;
  status.padsMs = Date.now() - t0;
  if (scale) delete scale.options;        // long option lists are not needed
  publishState({ ...device, transport, groups, sounds: s?.sounds || [], focusedGroup: focused, notes, scale: scale ?? device.scale });
}

// 3) Info that rarely changes
let lastSystem = 0;
async function infoWork(c) {
  const t0 = Date.now();
  const opt = (p) => p.catch(() => null);
  const wantSystem = Date.now() - lastSystem > 10000;
  const [project, performance, perform, arranger, system] = await Promise.all([
    c.callJson("get_project"),
    opt(c.callJson("get_performance")),
    opt(c.callJson("get_perform_settings")),
    opt(c.callJson("get_arranger")),
    wantSystem ? opt(c.callJson("get_system_settings")) : Promise.resolve(device.system),
  ]);
  if (wantSystem) lastSystem = Date.now();
  if (perform) delete perform.snapshots;  // can be long, not needed
  status.infoMs = Date.now() - t0;
  publishState({ ...device, project, performance, perform, arranger, system: system ?? device.system });
}

function startLoops() {
  runLoop(() => settings.screenshotIntervalMs, displayWork);
  runLoop(() => settings.padsIntervalMs, padsWork);
  runLoop(() => settings.infoIntervalMs, infoWork);
}

// ---------- Web server (reachable from this computer only) ----------

const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml" };

function sendJson(res, code, obj) {
  res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(obj));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let b = "";
    req.on("data", (d) => {
      b += d;
      if (b.length > 1e5) { reject(new Error("request too large")); req.destroy(); }
    });
    req.on("end", () => { try { resolve(b ? JSON.parse(b) : {}); } catch (e) { reject(e); } });
    req.on("error", reject);
  });
}

// Protection against other websites in the same browser (CSRF / DNS rebinding):
// - every request must be addressed to localhost or 127.0.0.1 on our own port,
// - requests that change something must be JSON and carry our own header. Browsers
//   only send such requests cross-site after a CORS preflight, which we never allow.
function allowedHost(req) {
  const host = String(req.headers.host || "").toLowerCase();
  return host === `localhost:${settings.uiPort}` || host === `127.0.0.1:${settings.uiPort}`;
}
function allowedWrite(req) {
  const origin = req.headers.origin;
  if (origin && origin !== `http://localhost:${settings.uiPort}` && origin !== `http://127.0.0.1:${settings.uiPort}`) return false;
  return req.headers["x-mplus-mirror"] === "1" && String(req.headers["content-type"] || "").startsWith("application/json");
}

function longPoll(req, res, waiters, timeoutMs, send) {
  let done = false;
  const drop = () => { const i = waiters.indexOf(finish); if (i >= 0) waiters.splice(i, 1); };
  const finish = () => { if (done) return; done = true; clearTimeout(timer); drop(); send(); };
  const timer = setTimeout(finish, timeoutMs);
  waiters.push(finish);
  req.on("close", () => { if (!done) { done = true; clearTimeout(timer); drop(); } });
}

const server = http.createServer(async (req, res) => {
  if (!allowedHost(req)) { res.writeHead(403); return res.end(); }
  const u = new URL(req.url, "http://localhost");
  try {
    if (req.method === "POST" && !allowedWrite(req)) { res.writeHead(403); return res.end(); }

    if (u.pathname === "/api/state" && req.method === "GET") {
      // long poll: with ?after=… the answer comes as soon as something changes, at the latest after 1 s
      const after = Number(u.searchParams.get("after") || 0);
      const send = () => sendJson(res, 200, { version: VERSION, update, about: ABOUT, paused, settings, status, device, url: client.url, languages: LANGS });
      if (!u.searchParams.has("after") || status.stateTime > after) return send();
      return longPoll(req, res, stateWaiters, 1000, send);
    }
    if (u.pathname === "/api/frame" && req.method === "GET") {
      // long poll: answers as soon as there is an image newer than "after" (waits up to 1.5 s)
      const after = Number(u.searchParams.get("after") || 0);
      const send = () => {
        if (!frame || status.frameTime <= after) { res.writeHead(204, { "Cache-Control": "no-store" }); return res.end(); }
        res.writeHead(200, { "Content-Type": "image/png", "Cache-Control": "no-store", "X-Frame-Time": String(status.frameTime) });
        res.end(frame);
      };
      if (frame && status.frameTime > after) return send();
      return longPoll(req, res, frameWaiters, 1500, send);
    }
    if (u.pathname === "/api/frame.png" && req.method === "GET") {
      if (!frame) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { "Content-Type": "image/png", "Cache-Control": "no-store" });
      return res.end(frame);
    }
    if (u.pathname === "/api/shutdown" && req.method === "POST") {
      sendJson(res, 200, { ok: true });
      console.log(t("log.quit"));
      setTimeout(() => process.exit(0), 300);
      return;
    }
    if (u.pathname === "/api/pause" && req.method === "POST") {
      paused = !paused;
      console.log(paused ? t("log.paused") : t("log.resumed"));
      return sendJson(res, 200, { paused });
    }
    if (u.pathname === "/api/test" && req.method === "POST") {
      const { s, errors } = validateSettings(await readBody(req));
      if (errors.length) return sendJson(res, 400, { ok: false, error: errors.join("; ") });
      const test = new McpClient(buildUrl(s), { timeoutMs: 6000, clientName: "mplus-mirror-test" });
      const t0 = Date.now();
      try {
        const info = await test.connect();
        const app = await test.callJson("get_app_info");
        return sendJson(res, 200, { ok: true, ms: Date.now() - t0, url: test.url, serverInfo: info, app });
      } catch (err) {
        return sendJson(res, 200, { ok: false, url: test.url, error: errText(err) });
      }
    }
    if (u.pathname === "/api/report" && req.method === "GET") {
      res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
      return res.end(await buildReport());
    }
    if (u.pathname === "/api/settings" && req.method === "POST") {
      const { s, errors } = validateSettings(await readBody(req));
      if (errors.length) return sendJson(res, 400, { ok: false, error: errors.join("; ") });
      const uiPortChanged = s.uiPort !== settings.uiPort;
      const urlChanged = buildUrl(s) !== buildUrl(settings);
      const updateCheckChanged = s.updateCheck !== settings.updateCheck;
      settings = s;
      saveSettings(settings);
      if (urlChanged) reconnectRequested = true;
      if (updateCheckChanged) checkUpdate();
      console.log(t("log.saved"));
      return sendJson(res, 200, { ok: true, settings, restartNeeded: uiPortChanged });
    }
    if (req.method !== "GET") { res.writeHead(405); return res.end(); }

    // static files from public/ only
    const file = u.pathname === "/" ? "/index.html" : u.pathname;
    const full = path.normalize(path.join(PUBLIC, file));
    if (!full.startsWith(PUBLIC + path.sep) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
      res.writeHead(404); return res.end("Not found");
    }
    res.writeHead(200, { "Content-Type": MIME[path.extname(full)] || "application/octet-stream", "Cache-Control": "no-store" });
    fs.createReadStream(full).pipe(res);
  } catch (err) {
    sendJson(res, 500, { ok: false, error: err.message });
  }
});

server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.log(t("log.portBusy", { port: settings.uiPort }));
    process.exit(1);
  }
  throw err;
});

server.listen(settings.uiPort, "127.0.0.1", () => {
  console.log(t("log.start", { v: VERSION, url: `http://localhost:${settings.uiPort}` }));
  console.log(t("log.maschine", { url: client.url }));
  console.log(t("log.file", { path: logFile.file }));
  startLoops();
  checkUpdate();
  setInterval(checkUpdate, 24 * 60 * 60 * 1000);
  if (!process.argv.includes("--no-open")) openUi(`http://localhost:${settings.uiPort}`);
});

// ---------- Open the window ----------

function openUi(url) {
  const mode = settings.openWindow;
  if (mode === "none") return;
  // a missing program is reported asynchronously via "error"; it must never crash the server
  const run = (cmd, args) => {
    try {
      const child = spawn(cmd, args, { detached: true, stdio: "ignore" });
      child.on("error", () => console.log(t("log.openFailed", { url })));
      child.unref();
      return true;
    } catch {
      return false;
    }
  };
  if (process.platform === "win32") {
    if (mode === "app") {
      const bases = [process.env["ProgramFiles(x86)"], process.env.ProgramFiles, process.env.LOCALAPPDATA].filter(Boolean);
      const candidates = [];
      for (const base of bases) {
        candidates.push(path.join(base, "Microsoft", "Edge", "Application", "msedge.exe"));
        candidates.push(path.join(base, "Google", "Chrome", "Application", "chrome.exe"));
      }
      const exe = candidates.find((c) => fs.existsSync(c));
      if (exe && run(exe, [`--app=${url}`, "--window-size=1240,1180"])) return;
    }
    run("cmd", ["/c", "start", "", url]); // url only contains the validated numeric port
  } else if (process.platform === "darwin") {
    if (mode === "app" && fs.existsSync("/Applications/Google Chrome.app")) {
      if (run("open", ["-na", "Google Chrome", "--args", `--app=${url}`])) return;
    }
    run("open", [url]);
  } else {
    const onPath = (b) => (process.env.PATH || "").split(":").some((d) => d && fs.existsSync(path.join(d, b)));
    if (mode === "app") {
      for (const b of ["chromium", "chromium-browser", "google-chrome"]) {
        if (onPath(b) && run(b, [`--app=${url}`])) return;
      }
    }
    if (onPath("xdg-open")) run("xdg-open", [url]);
    else console.log(t("log.openFailed", { url }));
  }
}
