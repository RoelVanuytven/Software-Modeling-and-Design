import { createRequire } from "node:module";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const require = createRequire(import.meta.url);

/** Eenvoudige localStorage in het geheugen. */
function memoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
    raw: map,
  };
}

/** Laadt storage.js telkens opnieuw, zodat de interne toestand (beschikbaar, kopie) per test fris is. */
function freshStorage() {
  delete require.cache[require.resolve("../js/storage.js")];
  return require("../js/storage.js");
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("normalize", () => {
  const store = freshStorage();

  it("geeft standaardwaarden bij lege of ongeldige invoer", () => {
    for (const input of [null, undefined, 42, "tekst"]) {
      expect(store.normalize(input)).toEqual({
        version: 1,
        cards: {},
        settings: { newPerSession: 20, topics: null },
      });
    }
  });

  it("houdt geldige kaarten en corrigeert foute waarden", () => {
    const data = store.normalize({
      cards: {
        q001: { box: 9, due: 5, seen: -1, correct: 2, lastResult: "x", relearning: "ja" },
        q002: { box: "a", due: 1 },
        q003: null,
      },
    });
    expect(Object.keys(data.cards)).toEqual(["q001"]);
    expect(data.cards.q001).toMatchObject({ box: 6, due: 5, seen: 0, correct: 2, lastResult: null, relearning: false });
  });

  it("begrenst het aantal nieuwe vragen en houdt enkel tekst-onderwerpen", () => {
    const data = store.normalize({ cards: {}, settings: { newPerSession: 9999, topics: ["data", 3, "java"] } });
    expect(data.settings.newPerSession).toBe(store.MAX_NEW_PER_SESSION);
    expect(data.settings.topics).toEqual(["data", "java"]);
  });
});

describe("clampNewPerSession", () => {
  const store = freshStorage();

  it.each([
    ["5", 5],
    [-3, 0],
    [12.6, 13],
    ["abc", 20],
  ])("%s → %i", (input, expected) => {
    expect(store.clampNewPerSession(input)).toBe(expected);
  });
});

describe("parseImport", () => {
  const store = freshStorage();

  it("weigert tekst die geen JSON is", () => {
    expect(() => store.parseImport("geen json")).toThrow("Dit bestand is geen geldige JSON.");
  });

  it("weigert JSON zonder voortgang", () => {
    expect(() => store.parseImport("{}")).toThrow("Dit bestand bevat geen voortgang van deze quiz.");
    expect(() => store.parseImport("null")).toThrow("Dit bestand bevat geen voortgang van deze quiz.");
  });

  it("leest een export terug in", () => {
    const original = store.normalize({ cards: { q001: { box: 2, due: 10, seen: 3 } }, settings: { newPerSession: 7 } });
    const imported = store.parseImport(store.toExport(original));
    expect(imported).toEqual(original);
  });
});

describe("load, save en reset met werkende localStorage", () => {
  let storage;
  let store;

  beforeEach(() => {
    storage = memoryStorage();
    vi.stubGlobal("localStorage", storage);
    store = freshStorage();
  });

  it("geeft standaardwaarden als er nog niets bewaard is", () => {
    expect(store.load().cards).toEqual({});
    expect(store.isAvailable()).toBe(true);
  });

  it("bewaart en laadt de voortgang onder de vaste sleutel", () => {
    const data = store.load();
    data.cards.q001 = { box: 1, due: 123, seen: 1 };
    expect(store.save(data)).toBe(true);
    expect(storage.raw.has(store.KEY)).toBe(true);
    expect(freshStorage().load().cards.q001).toMatchObject({ box: 1, due: 123, seen: 1 });
  });

  it("wist de voortgang bij reset", () => {
    store.save(store.normalize({ cards: { q001: { box: 1, due: 1 } } }));
    expect(store.reset().cards).toEqual({});
    expect(storage.raw.has(store.KEY)).toBe(false);
  });

  it("valt terug op standaardwaarden bij beschadigde gegevens", () => {
    storage.setItem(store.KEY, "{kapot");
    expect(store.load().cards).toEqual({});
    expect(store.isAvailable()).toBe(false);
  });
});

describe("zonder werkende localStorage", () => {
  it("werkt verder in het geheugen en meldt dat opslaan niet kan", () => {
    vi.stubGlobal("localStorage", {
      getItem() {
        throw new Error("geblokkeerd");
      },
      setItem() {
        throw new Error("geblokkeerd");
      },
      removeItem() {
        throw new Error("geblokkeerd");
      },
    });
    const store = freshStorage();
    const data = store.load();
    expect(store.isAvailable()).toBe(false);
    data.cards.q001 = { box: 1, due: 1, seen: 1 };
    expect(store.save(data)).toBe(false);
    expect(store.load().cards.q001).toBeDefined();
    expect(store.reset().cards).toEqual({});
  });
});
