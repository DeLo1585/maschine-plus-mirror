// Translations shared by the server, the benchmark and the web interface.
// Language files live in public/i18n/<code>.json; English is the fallback.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "i18n");
const cache = new Map();

function load(lang) {
  if (!/^[a-z]{2}$/.test(String(lang))) return {};   // only plain language codes, never a path
  if (cache.has(lang)) return cache.get(lang);
  let dict = {};
  try { dict = JSON.parse(fs.readFileSync(path.join(DIR, `${lang}.json`), "utf8")); } catch { /* missing language */ }
  cache.set(lang, dict);
  return dict;
}

// Available languages: { en: "English", de: "Deutsch", … }
export function languages() {
  const out = {};
  for (const f of fs.readdirSync(DIR).filter((f) => f.endsWith(".json")).sort()) {
    const code = f.slice(0, -5);
    out[code] = load(code)._name || code;
  }
  // sorted by display name, so the list reads English, French, German, Spanish …
  return Object.fromEntries(Object.entries(out).sort((a, b) => a[1].localeCompare(b[1])));
}

export function translator(getLang) {
  return (key, params = {}) => {
    const lang = typeof getLang === "function" ? getLang() : getLang;
    const s = load(lang)[key] ?? load("en")[key] ?? key;
    return s.replace(/\{(\w+)\}/g, (m, k) => (params[k] !== undefined ? String(params[k]) : m));
  };
}
