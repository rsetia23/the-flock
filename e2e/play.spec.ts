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
  // The real answer is shown for fun, and says so.
  await expect(page.getByText("Not scored")).toBeVisible();
  await page.getByRole("button", { name: nextLabel }).click();
};

test("on a small phone, the guess box and button show without scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await openGame(page);
  await expect(page.getByLabel("Your guess")).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("button", { name: "Join the flock" })).toBeInViewport({ ratio: 1 });
});

test("plays all five questions and shows the results", async ({ page }) => {
  await openGame(page);
  for (let i = 0; i < 4; i++) await answer(page, "50", "Next pasture");
  await answer(page, "50", "See today's results");

  await expect(page.getByText("today's flock")).toBeVisible();
  // "Share your score" where the phone's share sheet opens, "Copy your score" elsewhere.
  const shareButton = page.getByRole("button", { name: /^(Share|Copy) your score$/ });
  await expect(shareButton).toBeVisible();
  await expect(page.getByLabel("Share text preview")).toContainText("The Flock");
  // Share comes right after the score, before the five per-question rows.
  const shareTop = (await shareButton.boundingBox())?.y ?? Infinity;
  const listTop = (await page.locator("ol").filter({ has: page.locator(".sheep") }).first().boundingBox())?.y ?? 0;
  if (page.viewportSize()!.width < 768) expect(shareTop).toBeLessThan(listTop);
});

test("players can suggest a question after their results, and only there", async ({ page }) => {
  await openGame(page);
  // Not while playing: the question screens stay about guessing.
  await expect(page.getByRole("textbox", { name: "Got a question for the flock?" })).toHaveCount(0);
  for (let i = 0; i < 4; i++) await answer(page, "50", "Next pasture");
  await answer(page, "50", "See today's results");

  const box = page.getByLabel("Got a question for the flock?");
  await box.fill("How many windows does the Empire State Building have?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Thanks! 🐑")).toBeVisible();
  await expect(box).toHaveValue("");

  // Too short: the server says why, and nothing is saved.
  await box.fill("cows?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText(/a bit short/)).toBeVisible();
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

test("the results screen links to your past days", async ({ page }) => {
  await openGame(page);
  for (let i = 0; i < 4; i++) await answer(page, "50", "Next pasture");
  await answer(page, "50", "See today's results");

  await page.getByRole("link", { name: "See your past days" }).click();
  await expect(page.getByRole("heading", { name: "Your past days" })).toBeVisible();
  // Today isn't locked until midnight, so it isn't in the history yet.
  await expect(page.getByText("No finished days yet.")).toBeVisible();
  await expect(page.getByText("1 day of wool so far")).toBeVisible();
});

test("past days show final scores and streaks", async ({ page }) => {
  // Demo mode only: plays the days since launch for this browser, then opens /history.
  await page.goto("/api/dev/seed-history?days=30");
  await expect(page).toHaveURL(/\/history$/);
  await expect(page.getByText("Longest streak")).toBeVisible();
  const days = page.getByRole("list", { name: "Past days, newest first" }).getByRole("listitem");
  await expect(days.first()).toContainText(/Day \d+/);
  await expect(days.first()).toContainText("/500");

  // The calendar opens on this month; tapping a played day opens it in full.
  const calendar = page.getByRole("region", { name: "Calendar of past days" });
  await expect(calendar.getByRole("button", { name: "Next month" })).toBeDisabled();
  const firstRow = await days.first().textContent();
  const day = firstRow?.match(/Day (\d+)/)?.[1];
  const cell = calendar.getByRole("link", { name: new RegExp(`^Day ${day},`) });
  // On the 1st, the newest past day is in last month.
  if ((await cell.count()) === 0) await calendar.getByRole("button", { name: "Previous month" }).click();
  await cell.click();

  await expect(page).toHaveURL(/\/history\/\d{4}-\d{2}-\d{2}$/);
  await expect(page.getByText(new RegExp(`^Day ${day} · .+ · final$`))).toBeVisible();
  const pastures = page.getByRole("list", { name: "That day's pastures" }).getByRole("listitem");
  await expect(pastures).toHaveCount(5);
  await expect(pastures.first()).toContainText("Real answer");
  await pastures.first().getByRole("button", { name: /Show the meadow/ }).click();
  await expect(pastures.first().getByRole("button", { name: "Hide the meadow" })).toBeVisible();

  await page.getByRole("link", { name: "‹ Your past days" }).click();
  await expect(page.getByText("Longest streak")).toBeVisible();
});

test("a day you haven't played can't be opened", async ({ page }) => {
  await page.goto("/history/2026-12-12");
  await expect(page.getByText("That day isn't in your history.")).toBeVisible();
  const res = await page.request.get("/api/history/2999-01-01");
  expect(res.status()).toBe(404);
});

test("every visit renews the player cookie for another 400 days", async ({ request }) => {
  const cookieOf = (headers: { name: string; value: string }[]) =>
    headers.find((h) => h.name.toLowerCase() === "set-cookie" && h.value.startsWith("median_pid="))?.value;

  const first = cookieOf((await request.get("/api/today")).headersArray());
  expect(first).toMatch(/Max-Age=34560000/);
  // A returning player (the request context keeps the cookie) gets the same id, renewed.
  const again = cookieOf((await request.get("/api/today")).headersArray());
  expect(again).toMatch(/Max-Age=34560000/);
  expect(again?.split(";")[0]).toBe(first?.split(";")[0]);
});

test("the privacy page is linked from every page", async ({ page }) => {
  await openGame(page);
  await page.getByRole("link", { name: "Privacy" }).click();
  await expect(page.getByRole("heading", { name: "Privacy", level: 2 })).toBeVisible();
  await expect(page.getByText("median_pid")).toBeVisible();
  await page.getByRole("link", { name: "Back to the flock" }).click();
  await expect(page).toHaveURL(/\/$/);
});

// Accounts use the dev stand-in for Google here (in-memory store only):
// /auth/google?as=<name>@example.com signs in as that person.
const signIn = async (page: Page, as: string) => {
  await page.goto(`/auth/google?next=/history&as=${as}`);
  await expect(page).toHaveURL(/\/history$/); // the ?signin= result is shown, then removed
};
const pastDays = (page: Page) => page.getByRole("list", { name: "Past days, newest first" }).getByRole("listitem");
/** How many past days the page lists, once the list has loaded. */
const countPastDays = async (page: Page) => {
  await expect(pastDays(page).first()).toBeVisible();
  return pastDays(page).count();
};

test("signing in keeps your history, and follows you to another device", async ({ browser, page }) => {
  const who = `merge-${test.info().project.name}@example.com`;
  await page.goto("/api/dev/seed-history?days=30");
  await expect(page.getByRole("region", { name: "Save your streak" })).toBeVisible();
  const before = await countPastDays(page);

  await signIn(page, who);
  await expect(page.getByText("Your streak is saved.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Your account" })).toContainText(who);
  await expect(pastDays(page)).toHaveCount(before);

  // A second device that played today first, then signs in to the same account.
  const laptop = await browser.newContext();
  const other = await laptop.newPage();
  await openGame(other);
  for (let i = 0; i < 4; i++) await answer(other, "50", "Next pasture");
  await answer(other, "50", "See today's results");
  await expect(other.getByRole("link", { name: "Save your streak with Google" })).toBeVisible();
  await signIn(other, who);
  await expect(other.getByText("this device's days joined your history")).toBeVisible();
  await expect(pastDays(other)).toHaveCount(before);
  await other.goto("/");
  await expect(other.getByText("today's flock")).toBeVisible(); // today's game came along
  await laptop.close();
});

test("the header account button leads to your account", async ({ page }) => {
  await openGame(page);
  await page.getByRole("link", { name: "Sign in to save your streak" }).click();
  await expect(page).toHaveURL(/\/history#account$/);
  await expect(page.getByRole("region", { name: "Save your streak" })).toBeInViewport();

  await signIn(page, `header-${test.info().project.name}@example.com`);
  const button = page.getByRole("link", { name: "Your account" });
  await expect(button).toHaveText("H");
  await page.goto("/privacy");
  await button.click();
  await expect(page.getByRole("region", { name: "Your account" })).toBeInViewport();

  // Deleting the account turns the header button back into "sign in".
  await page.getByRole("button", { name: "Delete account" }).click();
  await page.getByRole("region", { name: "Your account" }).getByRole("button", { name: "Delete account" }).click();
  await expect(page.getByRole("link", { name: "Sign in to save your streak" })).toBeVisible();
});

test("signing out starts fresh; signing back in brings the days back", async ({ page }) => {
  const who = `out-${test.info().project.name}@example.com`;
  await page.goto("/api/dev/seed-history?days=30");
  const before = await countPastDays(page);
  await signIn(page, who);

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByText("No finished days yet.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Save your streak" })).toBeVisible();

  await signIn(page, who);
  await expect(page.getByText("Welcome back")).toBeVisible();
  await expect(pastDays(page)).toHaveCount(before);
});

test("deleting your account keeps your days on this device", async ({ page }) => {
  await page.goto("/api/dev/seed-history?days=30");
  const before = await countPastDays(page);
  await signIn(page, `delete-${test.info().project.name}@example.com`);

  const account = page.getByRole("region", { name: "Your account" });
  await account.getByRole("button", { name: "Delete account" }).click();
  await expect(account).toContainText("Your email is removed");
  await account.getByRole("button", { name: "Delete account" }).click();
  await expect(page.getByRole("region", { name: "Save your streak" })).toBeVisible();
  await expect(page.getByText("Your streak is saved.")).toBeHidden();
  await expect(pastDays(page)).toHaveCount(before);
});

test("account changes only accept requests from the site itself", async ({ request }) => {
  const res = await request.post("/api/account/sign-out", { headers: { Origin: "https://evil.example" } });
  expect(res.status()).toBe(403);
});

test("signed in, you can play a missed day late without touching your streak", async ({ page }) => {
  const who = `late-${test.info().project.name}@example.com`;
  // Day 10 back is missed and day 11 back half played (counted back from today).
  await page.goto("/api/dev/seed-history?days=30&skip=10&half=11");
  await expect(page.getByText("Sign in to play the days you missed.")).toBeVisible();
  await signIn(page, who);

  type History = { today: string; streak: number; played: number; playable: string[] };
  const history = async () => (await (await page.request.get("/api/history")).json()) as History;
  const before = await history();
  const back = (n: number) => new Date(Date.parse(`${before.today}T12:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
  const [missed, half] = [back(10), back(11)];
  expect(before.playable).toEqual(expect.arrayContaining([missed, half]));

  const answerLate = async (nextLabel: string | RegExp) => {
    await expect(page.getByRole("heading", { level: 2 })).toBeVisible();
    await page.getByLabel("Your guess").fill("50");
    await page.getByRole("button", { name: "Graze late" }).click();
    await expect(page.getByText("Played late · not ranked")).toBeVisible();
    await page.getByRole("button", { name: nextLabel }).click();
  };

  // A missed day: all five pastures, then the day in full.
  await page.goto(`/history/${missed}/play`);
  await expect(page.getByText(/Playing Day \d+ late/)).toBeVisible();
  for (let i = 0; i < 4; i++) await answerLate("Next pasture");
  await answerLate(/^See Day \d+$/);
  await expect(page).toHaveURL(new RegExp(`/history/${missed}$`));
  await expect(page.getByText(/· final · played late$/)).toBeVisible();
  await expect(page.getByText(/^Would have been top \d+%$/)).toBeVisible();

  // A half-played day: finish the three pastures left.
  await page.goto(`/history/${half}`);
  await page.getByRole("link", { name: "☾ Finish this day late" }).click();
  for (let i = 0; i < 2; i++) await answerLate("Next pasture");
  await answerLate(/^See Day \d+$/);
  await expect(page.getByText(/· final · 3 played late$/)).toBeVisible();
  await expect(page.getByRole("link", { name: "☾ Finish this day late" })).toHaveCount(0);

  const after = await history();
  expect(after.streak).toBe(before.streak);
  expect(after.played).toBe(before.played);
  expect(after.playable).not.toContain(missed);
  expect(after.playable).not.toContain(half);
});

test("playing a past day late needs an account", async ({ page }) => {
  await page.goto("/api/dev/seed-history?days=30&skip=10");
  const { today } = (await (await page.request.get("/api/history")).json()) as { today: string };
  const missed = new Date(Date.parse(`${today}T12:00:00Z`) - 10 * 86_400_000).toISOString().slice(0, 10);
  await page.goto(`/history/${missed}/play`);
  await expect(page.getByText("Sign in to play past days.")).toBeVisible();
  expect((await page.request.get(`/api/late/${missed}`)).status()).toBe(401);
  expect((await page.request.post("/api/late/guess", { data: { questionId: "x", value: 5 } })).status()).toBe(401);
});
