import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const { topics, questions } = require("../js/questions.js");
const ROOT = path.resolve(import.meta.dirname, "..");

describe("vragenbank", () => {
  it("bevat vragen", () => {
    expect(questions.length).toBeGreaterThan(200);
  });

  it("gebruikt unieke ids in het formaat q001", () => {
    const ids = questions.map((q) => q.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^q\d{3,}$/);
  });

  it("koppelt elke vraag aan een bestaand onderwerp, en elk onderwerp heeft vragen", () => {
    const topicIds = new Set(topics.map((t) => t.id));
    expect(topicIds.size).toBe(topics.length);
    for (const q of questions) expect(topicIds.has(q.topic), `${q.id}: onbekend onderwerp ${q.topic}`).toBe(true);
    for (const t of topics) expect(questions.some((q) => q.topic === t.id), `onderwerp ${t.id} zonder vragen`).toBe(true);
  });

  it("heeft geen lege of dubbele vragen", () => {
    const texts = questions.map((q) => q.question.trim().toLowerCase());
    for (const q of questions) {
      expect(q.question.trim(), `${q.id}: lege vraag`).not.toBe("");
      expect(q.answer.trim(), `${q.id}: leeg antwoord`).not.toBe("");
    }
    expect(new Set(texts).size).toBe(texts.length);
  });
});

describe("antwoorden", () => {
  const images = questions.flatMap((q) => [...q.answer.matchAll(/<img[^>]*\ssrc="([^"]+)"/g)].map((m) => ({ id: q.id, src: m[1] })));

  it("verwijzen naar afbeeldingen die bestaan in Resources/", () => {
    expect(images.length).toBeGreaterThan(0);
    for (const { id, src } of images) {
      expect(src, `${id}: gebruik een relatief pad Resources/...`).toMatch(/^Resources\//);
      expect(fs.existsSync(path.join(ROOT, decodeURI(src))), `${id}: ${src} bestaat niet`).toBe(true);
    }
  });

  it("zetten src altijd tussen aanhalingstekens", () => {
    for (const q of questions) expect(q.answer, q.id).not.toMatch(/src=[^"]/);
  });

  it("bevatten geen Java-generics die de browser als HTML-tag zou inslikken", () => {
    // Schrijf ArrayList&lt;Player&gt; in plaats van ArrayList<Player>.
    for (const q of questions) expect(q.answer, q.id).not.toMatch(/\w<(?!\/?(li|br|ul|ol|b|i|code)\b)\w*>/);
  });
});
