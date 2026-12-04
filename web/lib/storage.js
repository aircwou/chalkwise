// Small, crash-proof wrappers around the browser's localStorage.
// (Storage can be unavailable in private windows or locked-down browsers.)

export function readStore(key, fallback = null) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function writeStore(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function removeStore(key) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

export const KEYS = {
  geminiKey: "cw_own_gemini_key",
  groqKey: "cw_own_groq_key",
  tourDone: "cw_tour_done",
  lastCourse: "cw_last_course",
  draft: (tool) => `cw_draft_${tool}`,
};
