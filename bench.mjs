// M+ Mirror – frame rate test
// Polls get_hardware_screenshot at increasing rates and measures response time,
// frames per second reached, the Maschine's CPU load and audio overloads
// (audio_overload_count). Read-only, it changes nothing.
//
// Start:  node bench.mjs            (address from settings.json)
//         node bench.mjs http://192.168.1.50:3019/mcp
// Pause or quit M+ Mirror first so that only this test polls.
// For a realistic result let a project play (PLAY) while testing.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { McpClient, buildUrl } from "./src/mcp.mjs";
import { translator } from "./src/i18n.mjs";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DEF = { host: "maschine-plus.local", port: 3019, path: "/mcp", lang: "en" };
let raw = {};
try { raw = JSON.parse(fs.readFileSync(path.join(ROOT, "settings.json"), "utf8")) || {}; } catch {}
// take over only plausible values from settings.json
const cfg = {
  host: /^[A-Za-z0-9.\-]{1,253}$/.test(String(raw.host)) ? raw.host : DEF.host,
  port: Number.isInteger(raw.port) && raw.port > 0 && raw.port < 65536 ? raw.port : DEF.port,
  path: /^\/[A-Za-z0-9._~\-\/]{0,200}$/.test(String(raw.path)) ? raw.path : DEF.path,
  lang: /^[a-z]{2}$/.test(String(raw.lang)) ? raw.lang : DEF.lang,
};
const url = process.argv[2] || buildUrl(cfg);
const t = translator(cfg.lang);

// Stages: target time between two images in ms. 200 ms is the smallest interval M+ Mirror allows.
const STAGES = [1000, 500, 250, 200];
const STAGE_SECONDS = Number(process.env.BENCH_SECONDS) || 10;
const ABORT_LATENCY_MS = 2000;   // stop when an image takes longer than this

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const client = new McpClient(url, { clientName: "mplus-mirror-bench" });

async function perf() {
  const p = await client.callJson("get_performance");
  return { cpu: p?.cpu_load_percent ?? null, overloads: p?.audio_overload_count ?? null };
}

function stats(arr) {
  const s = [...arr].sort((a, b) => a - b);
  const q = (x) => s[Math.min(s.length - 1, Math.floor(x * s.length))];
  return { min: s[0], avg: s.reduce((a, b) => a + b, 0) / s.length, p95: q(0.95), max: s[s.length - 1] };
}

console.log(t("bench.target", { url }) + "\n");
await client.connect();
const app = await client.callJson("get_app_info");
console.log(`${app?.product ?? "Maschine"} ${app?.version ?? ""}`);
const tr = await client.callJson("get_transport");
console.log((tr?.playing ? t("bench.transportPlaying") : t("bench.transportStopped")) + "\n");

// base load without screenshots
const base = [];
for (let i = 0; i < 5; i++) { base.push((await perf()).cpu); await sleep(1000); }
const baseCpu = base.reduce((a, b) => a + b, 0) / base.length;
console.log(t("bench.baseline", { cpu: baseCpu.toFixed(1) }) + "\n");

const rows = [];
let stopped = null;
for (const target of STAGES) {
  const before = await perf();
  const lat = [];
  const cpus = [];
  const t0 = Date.now();
  let lastPerf = t0;
  while (Date.now() - t0 < STAGE_SECONDS * 1000) {
    const s = Date.now();
    await client.screenshot();
    const d = Date.now() - s;
    lat.push(d);
    if (d > ABORT_LATENCY_MS) { stopped = t("bench.slow", { ms: d }); break; }
    if (Date.now() - lastPerf >= 1000) { cpus.push((await perf()).cpu); lastPerf = Date.now(); }
    const wait = target - (Date.now() - s);
    if (wait > 0) await sleep(wait);
  }
  const elapsed = (Date.now() - t0) / 1000;
  const after = await perf();
  const st = stats(lat);
  const row = {
    [t("bench.colTarget")]: target ? `${(1000 / target).toFixed(1)} fps` : t("bench.max"),
    [t("bench.colReached")]: `${(lat.length / elapsed).toFixed(1)} fps`,
    [t("bench.colLatency")]: `${st.min}/${Math.round(st.avg)}/${st.p95}/${st.max}`,
    [t("bench.colCpu")]: cpus.length ? `${(cpus.reduce((a, b) => a + b, 0) / cpus.length).toFixed(1)} %` : "–",
    [t("bench.colOverloads")]: after.overloads != null && before.overloads != null ? after.overloads - before.overloads : "–",
  };
  rows.push(row);
  const v = Object.values(row);
  console.log(t("bench.row", { target: String(v[0]).padEnd(9), fps: String(v[1]).padEnd(9), lat: String(v[2]).padEnd(16), cpu: String(v[3]).padEnd(7), ov: v[4] }));
  if (typeof v[4] === "number" && v[4] > 0) { stopped = t("bench.overload"); }
  if (stopped) { console.log("\n" + t("bench.stopped", { reason: stopped })); break; }
  await sleep(2000); // short break between stages
}

console.log("\n" + t("bench.summary"));
console.table(rows);
console.log(t("bench.footer", { cpu: baseCpu.toFixed(1) }));
console.log(t("bench.advice"));
