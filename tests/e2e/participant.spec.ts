import { expect, test, type Page } from "@playwright/test";
import { axe, completeQuestionnaire, noHorizontalOverflow, previewToken, shot } from "./helpers";

const proj = () => test.info().project.name;

async function throughEligibility(page: Page) {
  await page.goto(`/?preview=${encodeURIComponent(previewToken())}&src=reddit`);
  await expect(page.locator("text=Researcher preview >> visible=true").first()).toBeVisible();
  await page.getByRole("link", { name: "Start the study" }).first().click();
  await expect(page.getByRole("heading", { name: "A few quick checks" })).toBeVisible();
  for (const [q, a] of [["18 years", "Yes"], ["English", "Yes"], ["bought something online", "Yes"], ["taken part in this study before", "No"]] as const) {
    await page.getByRole("group", { name: new RegExp(q) }).getByLabel(a).check();
  }
  await page.getByRole("button", { name: "Continue" }).click();
}

async function consent(page: Page) {
  await expect(page.getByRole("heading", { name: "Please read before deciding" })).toBeVisible();
  for (const cb of await page.getByRole("group", { name: "Consent" }).getByRole("checkbox").all()) {
    const text = (await cb.locator("xpath=..").textContent()) ?? "";
    if (!text.startsWith("Optional")) await cb.check();
  }
  await page.getByRole("button", { name: "I agree to take part" }).click();
  await expect(page.getByRole("heading", { name: "Your private withdrawal code" })).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
}

async function baseline(page: Page) {
  await expect(page.getByRole("heading", { name: "A little background" })).toBeVisible();
  await page.getByLabel("Age range").selectOption("25-34");
  await page.getByLabel("Country you live in").selectOption("India");
  await page.getByLabel("How often do you shop online?").selectOption("weekly");
  await page.getByLabel(/chatbots on shopping/).selectOption("monthly");
  await page.getByLabel(/AI tools such as/).selectOption("daily");
  await page.getByRole("radiogroup").nth(0).getByLabel(/^5/).check({ force: true });
  await page.getByRole("radiogroup").nth(1).getByLabel(/^6/).check({ force: true });
  await page.getByRole("button", { name: "Continue to the first task" }).click();
}

async function shopTask(page: Page, opts: { choose: boolean; label: string }) {
  await expect(page.getByRole("dialog", { name: /Task [12] of 2/ })).toBeVisible();
  await shot(page, `${proj()}-${opts.label}-brief`);
  await page.getByRole("button", { name: "Start shopping" }).click();
  await expect(page.getByText(/of 10 products/)).toBeVisible();
  await shot(page, `${proj()}-${opts.label}-catalogue`);
  await noHorizontalOverflow(page);
  // Open details of the first product
  await page.getByRole("button", { name: "Details" }).first().click();
  await expect(page.getByText("Strengths")).toBeVisible();
  await shot(page, `${proj()}-${opts.label}-detail`);
  await page.getByRole("button", { name: "Close" }).click();
  // Chat
  if (proj() === "mobile") await page.getByRole("button", { name: "Ask the shopping assistant" }).click();
  const input = page.getByLabel("Message the shopping assistant");
  await input.fill("<script>alert(1)</script> I need something for daily use under 5000");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.locator("text=<script>alert(1)</script>").first()).toBeVisible(); // rendered as text, not executed
  await expect(page.getByRole("button", { name: /^(Choose|Chosen)$/ }).last()).toBeVisible({ timeout: 15_000 });
  await shot(page, `${proj()}-${opts.label}-chat`);
  if (opts.choose) await page.getByRole("button", { name: "Choose" }).last().click();
  if (proj() === "mobile") await page.getByRole("button", { name: "Back to products" }).click();
  await page.getByRole("button", { name: "Finish task" }).click();
  if (!opts.choose) await page.getByLabel("I would not choose any of these products").check();
  await shot(page, `${proj()}-${opts.label}-finish`);
  await page.getByRole("button", { name: "Confirm decision" }).click();
}

test.describe("participant journey", () => {
  test("full journey: eligibility → consent → baseline → two tasks → questionnaires → debrief", async ({ page }) => {
    await throughEligibility(page);
    await axe(page, "consent");
    await shot(page, `${proj()}-consent`);
    await consent(page);
    await axe(page, "baseline");
    await shot(page, `${proj()}-baseline`);
    await baseline(page);
    await shopTask(page, { choose: true, label: "task1" });
    await expect(page.getByRole("heading", { name: /How do you feel about the shopping assistant/ })).toBeVisible();
    await axe(page, "questionnaire");
    await shot(page, `${proj()}-questionnaire`);
    await completeQuestionnaire(page);
    await shopTask(page, { choose: false, label: "task2" });
    await completeQuestionnaire(page);
    await expect(page.getByRole("heading", { name: "Thinking about both tasks…" })).toBeVisible();
    await shot(page, `${proj()}-final`);
    await completeQuestionnaire(page);
    await expect(page.getByRole("heading", { name: "Thank you for taking part" })).toBeVisible();
    await expect(page.getByText("Your private withdrawal code")).toBeVisible();
    await axe(page, "debrief");
    await shot(page, `${proj()}-debrief`);
  });

  test("refresh during a task restores the stage, chat and choice", async ({ page }) => {
    await throughEligibility(page);
    await consent(page);
    await baseline(page);
    await page.getByRole("button", { name: "Start shopping" }).click();
    if (proj() === "mobile") await page.getByRole("button", { name: "Ask the shopping assistant" }).click();
    await page.getByLabel("Message the shopping assistant").fill("which is best for battery?");
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByText("which is best for battery?", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Choose" }).last()).toBeVisible({ timeout: 15_000 });
    await page.reload();
    await expect(page.getByText(/Task 1 of 2/).first()).toBeVisible();
    if (proj() === "mobile") await page.getByRole("button", { name: "Ask the shopping assistant" }).click();
    await expect(page.getByText("which is best for battery?", { exact: true })).toBeVisible();
    await expect(page.getByText(/11 messages left/)).toBeVisible();
  });

  test("network interruption: message fails visibly and can be resent", async ({ page, context }) => {
    await throughEligibility(page);
    await consent(page);
    await baseline(page);
    await page.getByRole("button", { name: "Start shopping" }).click();
    if (proj() === "mobile") await page.getByRole("button", { name: "Ask the shopping assistant" }).click();
    await context.setOffline(true);
    await page.getByLabel("Message the shopping assistant").fill("are any waterproof?");
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByText("Not sent")).toBeVisible({ timeout: 15_000 });
    await expect(page.locator(".notice-warn")).toContainText(/could not reach|Could not send/i);
    await context.setOffline(false);
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByRole("button", { name: "Choose" }).last()).toBeVisible({ timeout: 15_000 });
  });

  test("consent refusal ends participation", async ({ page }) => {
    await throughEligibility(page);
    await page.getByRole("button", { name: "I do not want to take part" }).click();
    await expect(page.getByRole("heading", { name: "No problem" })).toBeVisible();
  });

  test("ineligible participants are stopped", async ({ page }) => {
    await page.goto(`/?preview=${encodeURIComponent(previewToken())}`);
    await page.getByRole("link", { name: "Start the study" }).first().click();
    await page.getByRole("group", { name: /18 years/ }).getByLabel("No").check();
    for (const q of ["English", "bought something online"]) await page.getByRole("group", { name: new RegExp(q) }).getByLabel("Yes").check();
    await page.getByRole("group", { name: /taken part in this study before/ }).getByLabel("No").check();
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByRole("heading", { name: "Thank you for your interest" })).toBeVisible();
  });

  test("in-study withdrawal deletes the session", async ({ page }) => {
    await throughEligibility(page);
    await consent(page);
    await page.getByRole("button", { name: "Withdraw" }).first().click();
    await page.getByRole("button", { name: "Withdraw and delete" }).click();
    await expect(page.getByRole("heading", { name: "You have withdrawn" })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: "A few quick checks" })).toBeVisible(); // session gone
  });
});

test.describe("recruitment gate and public pages", () => {
  test("study is closed to the public in APPROVAL_PENDING", async ({ page, request }) => {
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Start the study" }).first()).toBeDisabled();
    await axe(page, "landing");
    await noHorizontalOverflow(page);
    await shot(page, `${proj()}-landing-closed`);
    const r = await request.post("/api/p/start", { headers: { Origin: "http://localhost:3200" }, data: { eligibility: { isAdult: true, understandsEnglish: true, shoppedOnlineLast12m: true, previouslyParticipated: false }, client: {} } });
    expect(r.status()).toBe(403);
    expect((await r.json()).error.code).toBe("ENROLMENT_CLOSED");
  });

  test("forged preview tokens and cross-origin posts are refused", async ({ request }) => {
    const body = { eligibility: { isAdult: true, understandsEnglish: true, shoppedOnlineLast12m: true, previouslyParticipated: false }, client: {}, preview: "9999999999999.abc.forgedsignature" };
    expect((await request.post("/api/p/start", { headers: { Origin: "http://localhost:3200" }, data: body })).status()).toBe(403);
    expect((await request.post("/api/p/start", { headers: { Origin: "https://evil.example" }, data: body })).status()).toBe(403);
  });

  test("withdrawal-by-code page works and does not reveal whether a code exists", async ({ page }) => {
    await page.goto("/withdraw");
    await axe(page, "withdraw");
    await page.getByLabel("Withdrawal code").fill("ABCD-EFGH-JKLM");
    await page.getByRole("button", { name: "Withdraw and delete my answers" }).click();
    await expect(page.getByRole("status")).toContainText("If that code matched a record");
  });
});
