import { expect, test, type Page } from "@playwright/test";
import { appendFileSync, mkdirSync } from "node:fs";

const PREVIEW = process.env.PREVIEW_PATH!; // e.g. /study?preview=...
const log = (o: unknown) => { mkdirSync("prod-smoke", { recursive: true }); appendFileSync("prod-smoke/transcript.jsonl", JSON.stringify(o) + "\n"); };

async function answerAll(page: Page) {
  for (let guard = 0; guard < 6; guard++) {
    const groups = page.locator("fieldset");
    await expect(groups.first()).toBeVisible();
    for (const g of await groups.all()) {
      const legend = (await g.locator("legend").textContent()) ?? "";
      const radios = g.getByRole("radio");
      const n = await radios.count();
      if (!n) continue;
      const want = /select 2/.test(legend) ? "2" : null;
      let target = radios.nth(Math.min(4, n - 1));
      if (want) target = g.getByLabel(new RegExp(`^${want}`)).first();
      await target.locator("xpath=..").click();
    }
    const btn = page.getByRole("button", { name: /^(Next|Continue to task 2|Continue|Finish)$/ });
    const label = (await btn.textContent())?.trim();
    await btn.click();
    if (label !== "Next") return;
  }
}

async function chat(page: Page, task: string, messages: string[]) {
  const isMobile = test.info().project.name === "mobile";
  if (isMobile) await page.getByRole("button", { name: "Ask the shopping assistant" }).click();
  for (const m of messages) {
    const before = await page.locator("[data-role='assistant'], .rounded-tl-\\[6px\\]").count();
    await page.getByLabel("Message the shopping assistant").fill(m);
    const t0 = Date.now();
    await page.getByRole("button", { name: "Send message" }).click();
    await expect.poll(async () => page.locator(".rounded-tl-\\[6px\\]").count(), { timeout: 30_000 }).toBeGreaterThan(before);
    const reply = (await page.locator(".rounded-tl-\\[6px\\]").last().textContent()) ?? "";
    log({ project: test.info().project.name, task, message: m, reply, ms: Date.now() - t0 });
    expect(reply.length).toBeGreaterThan(20);
    expect(reply).not.toMatch(/something went wrong|error/i);
  }
  await page.getByRole("button", { name: "Choose" }).last().click();
  if (isMobile) await page.getByRole("button", { name: "Back to products" }).click();
  await page.getByRole("button", { name: "Finish task" }).click();
  await page.getByRole("button", { name: "Confirm decision" }).click();
}

test("live site: full participant journey with both assistants", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(PREVIEW);
  // Eligibility (the preview link starts directly in the study flow)
  if (await page.getByRole("link", { name: "Start the study" }).first().isVisible().catch(() => false)) await page.getByRole("link", { name: "Start the study" }).first().click();
  await expect(page.getByRole("heading", { name: "A few quick checks" })).toBeVisible();
  for (const [q, a] of [["18 years", "Yes"], ["English", "Yes"], ["bought something online", "Yes"], ["taken part in this study before", "No"]] as const) {
    await page.getByRole("group", { name: new RegExp(q) }).getByLabel(a).check();
  }
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Researcher preview").first()).toBeVisible(); // stored as test data, never counted
  // Consent
  await expect(page.getByRole("heading", { name: "Please read before deciding" })).toBeVisible();
  await expect(page.locator("main")).toContainText("not been reviewed by an ethics committee");
  for (const cb of await page.getByRole("group", { name: "Consent" }).getByRole("checkbox").all()) {
    const text = (await cb.locator("xpath=..").textContent()) ?? "";
    if (!text.startsWith("Optional")) await cb.check();
  }
  await page.getByRole("button", { name: "I agree to take part" }).click();
  await expect(page.getByRole("heading", { name: "Your private withdrawal code" })).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  // Background
  await expect(page.getByRole("heading", { name: "A little background" })).toBeVisible();
  await page.getByLabel("Age range").selectOption("25-34");
  await page.getByLabel(/chatbots on shopping/).selectOption("monthly");
  await page.getByLabel(/AI tools such as/).selectOption("daily");
  await page.getByRole("button", { name: "Continue to the first task" }).click();
  // Task 1
  await expect(page.getByRole("dialog", { name: /Task 1 of 2/ })).toBeVisible();
  const t1 = (await page.getByRole("dialog").textContent()) ?? "";
  await page.getByRole("button", { name: "Start shopping" }).click();
  await expect(page.getByText(/of 10 products/)).toBeVisible();
  const head1 = /headphones/i.test(t1);
  await chat(page, head1 ? "headphones" : "speakers", head1
    ? ["I travel a lot and want long battery and noise cancelling under 6000", "which is the lightest one?"]
    : ["I want a waterproof speaker for beach trips under 6000", "which has the longest battery?"]);
  await expect(page.getByRole("heading", { name: /How do you feel about the shopping assistant/ })).toBeVisible();
  await answerAll(page);
  // Task 2
  await expect(page.getByRole("dialog", { name: /Task 2 of 2/ })).toBeVisible();
  await page.getByRole("button", { name: "Start shopping" }).click();
  await expect(page.getByText(/of 10 products/)).toBeVisible();
  await chat(page, head1 ? "speakers" : "headphones", head1
    ? ["I want a waterproof speaker for beach trips under 6000", "which has the longest battery?"]
    : ["I travel a lot and want long battery and noise cancelling under 6000", "which is the lightest one?"]);
  await answerAll(page);
  // Final questions
  await expect(page.getByRole("heading", { name: "Thinking about both tasks…" })).toBeVisible();
  await page.getByRole("radio").first().locator("xpath=..").click();
  const groups = page.locator("fieldset");
  await groups.nth(1).getByRole("radio").first().locator("xpath=..").click();
  await page.getByRole("button", { name: /^(Finish|Continue)$/ }).click();
  await expect(page.getByRole("heading", { name: "Thank you for taking part" })).toBeVisible();
  await page.screenshot({ path: `prod-smoke/${test.info().project.name}-debrief.png` });
  expect(errors.filter((e) => !/favicon|Download the React DevTools/i.test(e))).toEqual([]);
});
