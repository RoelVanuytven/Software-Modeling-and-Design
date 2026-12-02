/*
 * storage.js — bewaart de voortgang in de browser (localStorage).
 *
 * Werkt localStorage niet (privévenster, geblokkeerd door de browser ...), dan blijft
 * de voortgang in het geheugen zolang de pagina open staat en meldt `isAvailable()` false.
 */
(function (root) {
  "use strict";

  const KEY = "smd-quiz:voortgang:v1";
  const VERSION = 1;
  const RESULTS = ["fout", "twijfel", "goed"];
  const DEFAULT_SETTINGS = { newPerSession: 20, topics: null };
  const MAX_NEW_PER_SESSION = 300;

  let available = true;
  let memoryCopy = null;

  function num(value) {
    return Number.isFinite(value) && value >= 0 ? value : 0;
  }

  function clampNewPerSession(value) {
    const n = Math.round(Number(value));
    if (!Number.isFinite(n)) return DEFAULT_SETTINGS.newPerSession;
    return Math.min(MAX_NEW_PER_SESSION, Math.max(0, n));
  }

  /** Zet om het even welke invoer om naar een geldige, volledige voortgangsstructuur. */
  function normalize(raw) {
    const data = { version: VERSION, cards: {}, settings: Object.assign({}, DEFAULT_SETTINGS) };
    if (!raw || typeof raw !== "object") return data;

    if (raw.cards && typeof raw.cards === "object") {
      Object.keys(raw.cards).forEach((id) => {
        const c = raw.cards[id];
        if (!c || typeof c !== "object" || !Number.isFinite(c.box) || !Number.isFinite(c.due)) return;
        data.cards[id] = {
          box: Math.min(6, Math.max(0, Math.round(c.box))),
          due: c.due,
          seen: num(c.seen),
          correct: num(c.correct),
          doubt: num(c.doubt),
          wrong: num(c.wrong),
          relearning: c.relearning === true,
          lastResult: RESULTS.includes(c.lastResult) ? c.lastResult : null,
          lastSeen: Number.isFinite(c.lastSeen) ? c.lastSeen : null,
        };
      });
    }

    if (raw.settings && typeof raw.settings === "object") {
      if (raw.settings.newPerSession !== undefined) {
        data.settings.newPerSession = clampNewPerSession(raw.settings.newPerSession);
      }
      if (Array.isArray(raw.settings.topics)) {
        data.settings.topics = raw.settings.topics.filter((t) => typeof t === "string");
      }
    }
    return data;
  }

  function getStore() {
    return root.localStorage;
  }

  function load() {
    try {
      const text = getStore().getItem(KEY);
      memoryCopy = normalize(text ? JSON.parse(text) : null);
    } catch (e) {
      available = false;
      memoryCopy = memoryCopy || normalize(null);
    }
    return memoryCopy;
  }

  function save(data) {
    memoryCopy = data;
    try {
      getStore().setItem(KEY, JSON.stringify(data));
      return true;
    } catch (e) {
      available = false;
      return false;
    }
  }

  function reset() {
    memoryCopy = normalize(null);
    try {
      getStore().removeItem(KEY);
    } catch (e) {
      available = false;
    }
    return memoryCopy;
  }

  /** Leest een geëxporteerd voortgangsbestand. Gooit een fout met een leesbare boodschap. */
  function parseImport(text) {
    let raw;
    try {
      raw = JSON.parse(text);
    } catch (e) {
      throw new Error("Dit bestand is geen geldige JSON.");
    }
    if (!raw || typeof raw !== "object" || !raw.cards || typeof raw.cards !== "object") {
      throw new Error("Dit bestand bevat geen voortgang van deze quiz.");
    }
    return normalize(raw);
  }

  function toExport(data) {
    return JSON.stringify(Object.assign({ exportedAt: new Date().toISOString() }, data), null, 2);
  }

  const QuizStorage = {
    KEY,
    MAX_NEW_PER_SESSION,
    normalize,
    clampNewPerSession,
    load,
    save,
    reset,
    parseImport,
    toExport,
    isAvailable: () => available,
  };

  if (typeof module === "object" && module.exports) {
    module.exports = QuizStorage;
  } else {
    root.QuizStorage = QuizStorage;
  }
})(typeof window !== "undefined" ? window : globalThis);
