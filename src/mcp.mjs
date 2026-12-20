// Small MCP client for the Streamable HTTP transport, without dependencies.
// Each instance has its own session with the Maschine+.

const PROTOCOL_VERSION = "2025-06-18";

// M+ Mirror only reads. Every tool it may call is listed here; anything else is refused
// before a request leaves the computer. None of these tools changes the Maschine.
export const READ_ONLY_TOOLS = new Set([
  "get_app_info",
  "get_hardware_screenshot",   // always called without arguments (its "path" argument would write a file)
  "get_transport",
  "list_groups",
  "list_sounds",
  "get_note_settings",
  "get_scale_engine",
  "get_project",
  "get_performance",
  "get_perform_settings",
  "get_arranger",
  "get_system_settings",
]);

// At most this many requests to the Maschine at the same time, across all loops.
export const MAX_PARALLEL = 3;
let active = 0;
const queue = [];
async function acquire() {
  if (active < MAX_PARALLEL) { active++; return; }
  await new Promise((resolve) => queue.push(resolve));
  active++;
}
function release() {
  active--;
  const next = queue.shift();
  if (next) next();
}

const MAX_RESPONSE_BYTES = 5 * 1024 * 1024;

// Network errors where the request most likely never got an answer, for example a dropped
// Wi-Fi packet or a connection the Maschine closed while it was being reused. All calls of
// M+ Mirror only read, so such a request is simply sent once more.
const RETRY_CODES = new Set(["ECONNRESET", "UND_ERR_SOCKET", "UND_ERR_CLOSED", "EPIPE", "ECONNABORTED", "ETIMEDOUT"]);
const isRetryable = (err) => RETRY_CODES.has(err?.cause?.code) || RETRY_CODES.has(err?.code);

// A session is only started again after this many failed calls in a row (or when the
// Maschine says the session expired). A single network hiccup keeps the session.
const FAILURES_BEFORE_RECONNECT = 3;

export class McpClient {
  #connecting = null;
  #failures = 0;

  constructor(url, { timeoutMs = 10000, clientName = "mplus-mirror", onConnect = null, onEvent = null } = {}) {
    this.url = url;
    this.onConnect = onConnect;   // called once per new session
    this.onEvent = onEvent;       // details for the log file (retries, new sessions)
    this.timeoutMs = timeoutMs;
    this.clientName = clientName;
    this.sessionId = null;
    this.version = PROTOCOL_VERSION;
    this.nextId = 1;
    this.ready = false;
  }

  async #post(message) {
    await acquire();
    try {
      return await this.#send(message);
    } finally {
      release();
    }
  }

  async #send(message) {
    const headers = {
      "Content-Type": "application/json",
      "Accept": "application/json, text/event-stream",
    };
    if (this.sessionId) headers["Mcp-Session-Id"] = this.sessionId;
    if (message.method !== "initialize") headers["MCP-Protocol-Version"] = this.version;

    const res = await fetch(this.url, {
      method: "POST",
      headers,
      body: JSON.stringify(message),
      signal: AbortSignal.timeout(this.timeoutMs),
      redirect: "error",
    });

    const sid = res.headers.get("mcp-session-id");
    if (sid) this.sessionId = sid;

    if (res.status === 404 && this.sessionId) {
      this.sessionId = null;
      this.ready = false;
      this.onEvent?.("session expired, starting a new one");
      throw new Error("Session expired, reconnecting");
    }
    if (message.id === undefined || res.status === 202) return null;
    if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
    if (Number(res.headers.get("content-length") || 0) > MAX_RESPONSE_BYTES) throw new Error("Response too large");

    const type = res.headers.get("content-type") || "";
    const text = await res.text();
    if (text.length > MAX_RESPONSE_BYTES * 2) throw new Error("Response too large");
    if (type.includes("text/event-stream")) {
      for (const block of text.split(/\r?\n\r?\n/)) {
        const data = block.split(/\r?\n/)
          .filter((l) => l.startsWith("data:"))
          .map((l) => l.slice(5).trimStart())
          .join("\n");
        if (!data) continue;
        try {
          const msg = JSON.parse(data);
          if (msg.id === message.id) return msg;
        } catch { /* other event */ }
      }
      throw new Error("No response in the event stream");
    }
    return JSON.parse(text);
  }

  // Starts a session. Calls that arrive while a session is being started wait for the same one,
  // so parallel requests never open several sessions on the Maschine.
  connect() {
    if (!this.#connecting) {
      this.#connecting = this.#initialize().finally(() => { this.#connecting = null; });
    }
    return this.#connecting;
  }

  async #initialize() {
    this.sessionId = null;
    this.ready = false;
    const res = await this.#post({
      jsonrpc: "2.0",
      id: this.nextId++,
      method: "initialize",
      params: {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: {},
        clientInfo: { name: this.clientName, version: "0.9" },
      },
    });
    if (res?.error) throw new Error("initialize: " + res.error.message);
    this.version = res?.result?.protocolVersion || PROTOCOL_VERSION;
    this.serverInfo = res?.result?.serverInfo || null;
    await this.#post({ jsonrpc: "2.0", method: "notifications/initialized" });
    this.ready = true;
    this.#failures = 0;
    this.onConnect?.(this.serverInfo);
    return this.serverInfo;
  }

  async callTool(name, args = {}) {
    if (!READ_ONLY_TOOLS.has(name)) throw new Error(`Tool "${name}" is not allowed (M+ Mirror is read-only)`);
    if (name === "get_hardware_screenshot") args = {};
    if (!this.ready) await this.connect();
    let res;
    for (let attempt = 1; ; attempt++) {
      try {
        res = await this.#post({
          jsonrpc: "2.0",
          id: this.nextId++,
          method: "tools/call",
          params: { name, arguments: args },
        });
        this.#failures = 0;
        break;
      } catch (err) {
        const code = err?.cause?.code || err?.code || err?.name || "error";
        if (attempt === 1 && this.ready && isRetryable(err)) {   // read-only: safe to repeat once
          this.onEvent?.(`${name}: connection dropped (${code}), sent again`);
          continue;
        }
        this.onEvent?.(`${name} failed: ${err.message}${err?.cause?.code ? ` (${err.cause.code})` : ""}`);
        if (++this.#failures >= FAILURES_BEFORE_RECONNECT && this.ready) {
          this.ready = false;
          this.onEvent?.(`${FAILURES_BEFORE_RECONNECT} failed requests in a row, starting a new session`);
        }
        throw err;
      }
    }
    if (res?.error) throw new Error(`${name}: ${res.error.message}`);
    const result = res?.result || {};
    if (result.isError) {
      const txt = (result.content || []).find((c) => c.type === "text")?.text;
      throw new Error(`${name}: ${txt || "error"}`);
    }
    return result;
  }

  // Calls a tool and returns its JSON result
  async callJson(name, args = {}) {
    const result = await this.callTool(name, args);
    if (result.structuredContent) return result.structuredContent;
    const txt = (result.content || []).find((c) => c.type === "text")?.text;
    if (!txt) return null;
    try { return JSON.parse(txt); } catch { return { text: txt }; }
  }

  // Screenshot of both displays as a PNG buffer
  async screenshot() {
    const result = await this.callTool("get_hardware_screenshot");
    const img = (result.content || []).find((c) => c.type === "image" && c.data);
    if (!img) throw new Error("No image in the response");
    return Buffer.from(img.data, "base64");
  }
}

export function buildUrl({ host, port, path }) {
  const p = path && path.startsWith("/") ? path : "/" + (path || "");
  return `http://${host}:${port}${p}`;
}
