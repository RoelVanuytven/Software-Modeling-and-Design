import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const S = require("../js/scheduler.js");

const NOW = Date.UTC(2026, 11, 2, 9, 0, 0);
const { MINUTE, HOUR, DAY } = S;

/** Een vraag die al eens beantwoord is, in een bepaalde doos en met een bepaald vervaltijdstip. */
function seenCard(box, due, extra = {}) {
  return { ...S.newCardState(), seen: 1, box, due, ...extra };
}

describe("grade: goed antwoord", () => {
  it("zet een nieuwe vraag in doos 1 en laat ze morgen terugkomen", () => {
    const card = S.grade(undefined, "goed", NOW);
    expect(card.box).toBe(1);
    expect(card.due - NOW).toBe(1 * DAY);
    expect(card.seen).toBe(1);
    expect(card.correct).toBe(1);
    expect(card.lastResult).toBe("goed");
    expect(card.lastSeen).toBe(NOW);
  });

  it("volgt de intervallen 1, 3, 7, 14, 30 en 60 dagen", () => {
    let card;
    const intervals = [];
    for (let i = 0; i < 6; i++) {
      card = S.grade(card, "goed", NOW);
      intervals.push((card.due - NOW) / DAY);
    }
    expect(intervals).toEqual([1, 3, 7, 14, 30, 60]);
  });

  it("gaat nooit verder dan de laatste doos", () => {
    let card;
    for (let i = 0; i < 10; i++) card = S.grade(card, "goed", NOW);
    expect(card.box).toBe(S.MAX_BOX);
    expect(card.due - NOW).toBe(60 * DAY);
  });
});

describe("grade: fout antwoord", () => {
  it("zet de vraag terug in doos 1, binnen een minuut opnieuw", () => {
    const card = S.grade(seenCard(4, NOW), "fout", NOW);
    expect(card.box).toBe(1);
    expect(card.due - NOW).toBe(1 * MINUTE);
    expect(card.relearning).toBe(true);
    expect(card.wrong).toBe(1);
  });

  it("laat de vraag na een fout eerst in doos 1 (morgen) bij het volgende goede antwoord", () => {
    const wrong = S.grade(seenCard(4, NOW), "fout", NOW);
    const later = NOW + 2 * MINUTE;
    const right = S.grade(wrong, "goed", later);
    expect(right.box).toBe(1);
    expect(right.due - later).toBe(1 * DAY);
    expect(right.relearning).toBe(false);
  });
});

describe("grade: twijfel", () => {
  it("houdt de doos en gebruikt de helft van het interval", () => {
    const card = S.grade(seenCard(3, NOW), "twijfel", NOW);
    expect(card.box).toBe(3);
    expect(card.due - NOW).toBe(3.5 * DAY);
    expect(card.doubt).toBe(1);
  });

  it("zet een nieuwe vraag in doos 1 en laat ze na 12 uur terugkomen", () => {
    const card = S.grade(undefined, "twijfel", NOW);
    expect(card.box).toBe(1);
    expect(card.due - NOW).toBe(12 * HOUR);
  });

  it("wist de 'opnieuw leren'-status", () => {
    const wrong = S.grade(seenCard(2, NOW), "fout", NOW);
    expect(S.grade(wrong, "twijfel", NOW).relearning).toBe(false);
  });
});

describe("grade: oefenmodus", () => {
  it("verschuift het schema niet bij een goed antwoord op een vraag die nog niet aan de beurt is", () => {
    const card = seenCard(2, NOW + 2 * DAY);
    const after = S.grade(card, "goed", NOW, { practice: true });
    expect(after.box).toBe(2);
    expect(after.due).toBe(card.due);
    expect(after.correct).toBe(1);
    expect(after.seen).toBe(2);
  });

  it("verschuift het schema wel bij een vraag die al aan de beurt is", () => {
    const after = S.grade(seenCard(2, NOW - 1), "goed", NOW, { practice: true });
    expect(after.box).toBe(3);
  });

  it("laat een fout antwoord altijd meetellen", () => {
    const after = S.grade(seenCard(4, NOW + 5 * DAY), "fout", NOW, { practice: true });
    expect(after.box).toBe(1);
    expect(after.relearning).toBe(true);
  });
});

describe("grade: ongeldige invoer", () => {
  it("weigert een onbekend resultaat", () => {
    expect(() => S.grade(undefined, "misschien", NOW)).toThrow(/Onbekend resultaat/);
    expect(() => S.nextSchedule(undefined, "misschien", NOW)).toThrow(/Onbekend resultaat/);
  });

  it("past de doorgegeven toestand niet aan", () => {
    const card = seenCard(2, NOW);
    const copy = { ...card };
    S.grade(card, "goed", NOW);
    expect(card).toEqual(copy);
  });
});

describe("statusfuncties", () => {
  it("herkent nieuwe, vervallen en beheerste vragen", () => {
    expect(S.isNew(undefined)).toBe(true);
    expect(S.isNew(S.newCardState())).toBe(true);
    expect(S.isDue(seenCard(1, NOW), NOW)).toBe(true);
    expect(S.isDue(seenCard(1, NOW + 1), NOW)).toBe(false);
    expect(S.isDue(undefined, NOW)).toBe(false);
    expect(S.isMastered(seenCard(S.MASTERED_BOX, NOW))).toBe(true);
    expect(S.isMastered(seenCard(S.MASTERED_BOX - 1, NOW))).toBe(false);
  });
});

describe("previewIntervals", () => {
  it("geeft per antwoord dezelfde wachttijd als grade", () => {
    const card = seenCard(2, NOW);
    const preview = S.previewIntervals(card, NOW);
    for (const result of S.RESULTS) {
      expect(preview[result]).toBe(S.grade(card, result, NOW).due - NOW);
    }
  });
});

describe("formatDuration", () => {
  it.each([
    [10 * 1000, "1 min"],
    [10 * MINUTE, "10 min"],
    [12 * HOUR, "12 u"],
    [24 * HOUR - MINUTE, "1 dag"],
    [3 * DAY, "3 dagen"],
  ])("%i ms → %s", (ms, text) => {
    expect(S.formatDuration(ms)).toBe(text);
  });
});

describe("buildQueue", () => {
  const questions = ["a", "b", "c", "d", "e", "f"].map((id, i) => ({ id, topic: i < 3 ? "t1" : "t2" }));

  it("zet vervallen vragen eerst (langst overtijd eerst) en daarna nieuwe tot de limiet", () => {
    const cards = {
      c: seenCard(2, NOW - 10),
      a: seenCard(1, NOW - 100),
      b: seenCard(1, NOW + 100),
    };
    expect(S.buildQueue(questions, cards, { now: NOW, newLimit: 2 })).toEqual(["a", "c", "d", "e"]);
  });

  it("filtert op onderwerp", () => {
    expect(S.buildQueue(questions, {}, { now: NOW, topics: ["t2"], newLimit: 10 })).toEqual(["d", "e", "f"]);
  });

  it("geeft geen nieuwe vragen bij limiet 0", () => {
    expect(S.buildQueue(questions, {}, { now: NOW, newLimit: 0 })).toEqual([]);
  });

  it("toont in oefenmodus alle vragen, zwakste doos eerst", () => {
    const cards = { a: seenCard(5, NOW + DAY), b: seenCard(1, NOW + DAY) };
    const queue = S.buildQueue(questions, cards, { now: NOW, mode: "practice", random: () => 0 });
    expect(queue).toHaveLength(6);
    expect(queue.indexOf("b")).toBe(4);
    expect(queue.at(-1)).toBe("a");
  });
});

describe("requeue", () => {
  it("zet een fout beantwoorde vraag na drie andere vragen terug", () => {
    expect(S.requeue(["a", "b", "c", "d", "e"], "x")).toEqual(["a", "b", "c", "x", "d", "e"]);
  });

  it("zet ze achteraan als er minder vragen over zijn", () => {
    expect(S.requeue(["a"], "x", 3)).toEqual(["a", "x"]);
    expect(S.requeue([], "x", 3)).toEqual(["x"]);
  });
});

describe("summarize", () => {
  it("telt nieuw, lerend, beheerst, nu te herhalen en binnen 24 uur", () => {
    const questions = ["a", "b", "c", "d", "e"].map((id) => ({ id }));
    const cards = {
      a: seenCard(1, NOW - 1),
      b: seenCard(2, NOW + 2 * HOUR),
      c: seenCard(5, NOW + 10 * DAY),
    };
    expect(S.summarize(questions, cards, NOW)).toEqual({
      total: 5,
      fresh: 2,
      learning: 2,
      mastered: 1,
      dueNow: 1,
      dueSoon: 1,
      nextDue: NOW + 2 * HOUR,
    });
  });
});
