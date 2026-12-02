import path from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test } from "@playwright/test";

const PAGE = pathToFileURL(path.resolve(import.meta.dirname, "..", "index.html")).href;
const KEY = "smd-quiz:voortgang:v1";

/** Zet bewaarde voortgang klaar voor de pagina laadt. */
async function withProgress(page, data) {
  await page.goto(PAGE);
  await page.evaluate(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), [KEY, data]);
  await page.reload();
}

test.describe("herhalingsquiz", () => {
  test("toont het overzicht met alle vragen", async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(PAGE);
    await expect(page.locator("#statNew")).toHaveText("254");
    await expect(page.locator("#startReview")).toHaveText("Start herhaling (20)");
    await expect(page.locator("#startPractice")).toHaveText("Alles oefenen (254)");
    await expect(page.locator("#topicList li")).toHaveCount(12);
    expect(errors).toEqual([]);
  });

  test("een fout antwoord komt na drie andere vragen terug", async ({ page }) => {
    await withProgress(page, { cards: {}, settings: { newPerSession: 5, topics: null } });
    await page.click("#startReview");
    const first = await page.locator("#questionText").textContent();

    await page.keyboard.press("Space");
    await expect(page.locator("#answerBox")).toBeVisible();
    await expect(page.locator("[data-hint=fout]")).toHaveText("1 min");
    await page.keyboard.press("1");

    const seen = [];
    for (let i = 0; i < 4; i++) {
      seen.push(await page.locator("#questionText").textContent());
      await page.click("#showAnswer");
      await page.click("[data-result=goed]");
    }
    expect(seen.indexOf(first)).toBe(3);
  });

  test("bewaart de voortgang na herladen", async ({ page }) => {
    await withProgress(page, { cards: {}, settings: { newPerSession: 2, topics: null } });
    await page.click("#startReview");
    for (let i = 0; i < 2; i++) {
      await page.click("#showAnswer");
      await page.click("[data-result=goed]");
    }
    await expect(page.locator("#doneSummary")).toContainText("2 goed");
    await page.reload();
    await expect(page.locator("#statLearning")).toHaveText("2");
    await expect(page.locator("#statNew")).toHaveText("252");
    await expect(page.locator("#nextDueInfo")).toContainText("Volgende herhaling over 1 dag");
  });

  test("zonder gekozen onderwerp kan je niet starten", async ({ page }) => {
    await page.goto(PAGE);
    await page.click("#selectNone");
    await expect(page.locator("#startReview")).toBeDisabled();
    await expect(page.locator("#startPractice")).toBeDisabled();
    await expect(page.locator("#nextDueInfo")).toHaveText("Kies minstens één onderwerp.");
  });

  test("toont afbeeldingen en Java-code in de antwoorden", async ({ page }) => {
    await withProgress(page, { cards: {}, settings: { newPerSession: 20, topics: ["java"] } });
    await page.click("#startReview");
    await expect(page.locator("#studyTopic")).toHaveText("Van UML naar Java");
    await page.click("#showAnswer");
    await page.click("[data-result=goed]");
    await expect(page.locator("#questionText")).toHaveText("multiplicity vertalen naar Java");
    await page.click("#showAnswer");
    await expect(page.locator("#answerBox")).toContainText("ArrayList<Player>");
    const img = page.locator("#answerBox img").first();
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((el) => el.complete && el.naturalWidth > 0)).toBe(true);
  });

  test("waarschuwt als de browser geen opslag toelaat", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        get() {
          throw new Error("geblokkeerd");
        },
      });
    });
    await page.goto(PAGE);
    await expect(page.locator("#storageWarning")).toBeVisible();
    await expect(page.locator("#startReview")).toBeEnabled();
  });
});
