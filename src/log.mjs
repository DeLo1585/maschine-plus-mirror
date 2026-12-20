// Log file next to the program: everything the console shows, plus a few connection details
// (retries, new sessions) that would only clutter the console. Kept small: above 1 MB the file
// is renamed to mplus-mirror.old.log and a new one is started.

import fs from "node:fs";
import path from "node:path";

const MAX_BYTES = 1024 * 1024;

const pad = (n) => String(n).padStart(2, "0");
function stamp(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function createLog(dir) {
  const file = path.join(dir, "mplus-mirror.log");
  const old = path.join(dir, "mplus-mirror.old.log");
  let disabled = false;

  function write(text) {
    if (disabled) return;
    try {
      try { if (fs.statSync(file).size > MAX_BYTES) fs.renameSync(file, old); } catch { /* no file yet */ }
      const lines = String(text).split(/\r?\n/).map((l) => `${stamp()} ${l}`).join("\n");
      fs.appendFileSync(file, lines + "\n", "utf8");
    } catch {
      disabled = true;   // e.g. a read-only folder: M+ Mirror keeps running without a log file
    }
  }

  // the last n lines (from the old file too, if the current one is short)
  function tail(n) {
    const read = (f) => { try { return fs.readFileSync(f, "utf8").split("\n").filter(Boolean); } catch { return []; } };
    let lines = read(file);
    if (lines.length < n) lines = read(old).concat(lines);
    return lines.slice(-n);
  }

  return { file, write, tail, get enabled() { return !disabled; } };
}
