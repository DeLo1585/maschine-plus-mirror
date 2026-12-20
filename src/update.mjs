// Optional update check: asks GitHub which release of M+ Mirror is the latest.
// This is the only connection M+ Mirror makes outside your local network. It is an ordinary
// HTTPS request without any data about you or your Maschine. It can be switched off in the settings.

export const REPO = "DeLo1585/maschine-plus-mirror";
const API = `https://api.github.com/repos/${REPO}/releases/latest`;
const PAGE = `https://github.com/${REPO}/releases/latest`;
const TAG_LINK = /^https:\/\/github\.com\/DeLo1585\/maschine-plus-mirror\/releases\/tag\/(v?[0-9.]{5,14})$/;
const MAX_BYTES = 512 * 1024;
const TIMEOUT_MS = 10000;

// "0.9.4" or "v0.9.4" → [0, 9, 4], anything else → null
export function parseVersion(v) {
  const m = /^v?(\d{1,4})\.(\d{1,4})\.(\d{1,4})$/.exec(String(v));
  return m ? m.slice(1).map(Number) : null;
}

// true if version a is newer than version b
export function isNewer(a, b) {
  const x = parseVersion(a), y = parseVersion(b);
  if (!x || !y) return false;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}

// The download link is always built here from the checked version number, never taken from a response.
const result = (v) => {
  const version = v.join(".");
  return { version, url: `https://github.com/${REPO}/releases/tag/v${version}` };
};

// Returns { version, url } of the latest published release. Throws when GitHub can't be reached.
// First the API. If it refuses (it allows 60 requests per hour and address, which a shared
// network can use up), the redirect of the "latest release" page to its tag is read instead.
export async function fetchLatest(current) {
  try {
    return await fromApi(current);
  } catch (err) {
    if (!/^HTTP (403|429)$/.test(err.message)) throw err;
    return await fromRedirect(current);
  }
}

async function fromApi(current) {
  const res = await fetch(API, {
    headers: { Accept: "application/vnd.github+json", "User-Agent": `mplus-mirror/${current}` },
    redirect: "error",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  if (Number(res.headers.get("content-length") || 0) > MAX_BYTES) throw new Error("response too large");
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_BYTES) throw new Error("response too large");
  const data = JSON.parse(buf.toString("utf8"));
  const v = parseVersion(data?.tag_name);
  if (!v || data.draft || data.prerelease) throw new Error("unexpected release data");
  return result(v);
}

async function fromRedirect(current) {
  const res = await fetch(PAGE, {
    method: "HEAD",
    headers: { "User-Agent": `mplus-mirror/${current}` },
    redirect: "manual",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const m = TAG_LINK.exec(res.headers.get("location") || "");
  const v = m && parseVersion(m[1]);
  if (!v) throw new Error(`no release redirect (HTTP ${res.status})`);
  return result(v);
}
