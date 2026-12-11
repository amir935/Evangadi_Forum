/**
 * In-memory activity log for the admin "System health" page.
 *
 * - Keeps the last 50 tagged errors/warnings (lines that start with "[AI]",
 *   "[Telegram]", "[Stuck]", "[auth]", ...), so admins can see them without
 *   opening stderr.log on the server.
 * - Counts successes/failures per AI provider (Claude, Gemini, Codex).
 *
 * It resets when the server restarts. That's fine for a health page.
 */

const MAX_EVENTS = 50;
const startedAt = Date.now();
const events = [];
const providers = {};

const toText = (args) =>
  args
    .map((a) => (a instanceof Error ? a.message : typeof a === "string" ? a : JSON.stringify(a)))
    .join(" ")
    .slice(0, 400);

/** Record one AI call result, e.g. recordProvider("Gemini", false, err) */
export function recordProvider(name, ok, error) {
  const p = (providers[name] ??= { ok: 0, failed: 0, lastOkAt: null, lastError: null, lastErrorAt: null });
  if (ok) {
    p.ok += 1;
    p.lastOkAt = new Date().toISOString();
  } else {
    p.failed += 1;
    p.lastError = String(error?.message ?? error ?? "Unknown error").slice(0, 200);
    p.lastErrorAt = new Date().toISOString();
  }
}

export const getProviderStats = () => structuredClone(providers);
export const getRecentEvents = () => [...events].reverse(); // newest first
export const getUptimeSeconds = () => Math.round((Date.now() - startedAt) / 1000);

let installed = false;

/**
 * Wrap console.error / console.warn once: everything still prints as before,
 * and tagged lines ("[Something] ...") are also kept in the list above.
 */
export function captureTaggedLogs() {
  if (installed) return;
  installed = true;

  for (const level of ["error", "warn"]) {
    const original = console[level].bind(console);
    console[level] = (...args) => {
      original(...args);
      const text = toText(args);
      if (text.startsWith("[")) {
        events.push({ at: new Date().toISOString(), level, text });
        if (events.length > MAX_EVENTS) events.shift();
      }
    };
  }
}
