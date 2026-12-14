import { expect, test, type Page } from "@playwright/test";
import demoDays from "../supabase/demo-questions.json";

const demoPrompts = new Set(demoDays.flat().map((q) => q.prompt));

test.beforeEach(async ({ request }) => {
  // Safety check: only ever play against the demo questions.
  const res = await request.get("/api/today");
  expect(res.ok()).toBe(true);
  const today = (await res.json()) as { questions: { prompt: string }[] };
  expect(today.questions).toHaveLength(5);
  for (const q of today.questions) expect(demoPrompts.has(q.prompt)).toBe(true);
});

const openGame = async (page: Page) => {
  await page.goto("/");
  // The rules sheet opens by itself on a first visit.
  await page.getByRole("button", { name: "Got it" }).click();
};

const answer = async (page: Page, value: string, nextLabel: string) => {
  await expect(page.getByRole("heading", { level: 2 })).toBeVisible();
  await page.getByLabel("Your guess").fill(value);
  await page.getByRole("button", { name: "Join the flock" }).click();
  await expect(page.getByText("/100")).toBeVisible();
  await expect(page.getByText(/Closer than \d+% of sheep/)).toBeVisible();
  await page.getByRole("button", { name: nextLabel }).click();
};

test("plays all five questions and shows the results", async ({ page }) => {
  await openGame(page);
  for (let i = 0; i < 4; i++) await answer(page, "50", "Next pasture");
  await answer(page, "50", "See today's results");

  await expect(page.getByText("today's flock")).toBeVisible();
  // "Share result" where the phone's share sheet opens, "Copy result" elsewhere.
  await expect(page.getByRole("button", { name: /^(Share|Copy) result$/ })).toBeVisible();
  await expect(page.getByLabel("Share text preview")).toContainText("The Flock");
});

test("a reload picks up where you left off", async ({ page }) => {
  await openGame(page);
  const first = await page.getByRole("heading", { level: 2 }).textContent();
  await answer(page, "50", "Next pasture");
  const second = await page.getByRole("heading", { level: 2 }).textContent();
  expect(second).not.toBe(first);

  await page.reload();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(second ?? "");
});

test("rejects a guess outside the allowed range", async ({ page }) => {
  await openGame(page);
  await page.getByLabel("Your guess").fill("0");
  await expect(page.getByText(/Pick a number from/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Join the flock" })).toBeDisabled();
});
