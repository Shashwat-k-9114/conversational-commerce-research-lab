import { createHmac, randomBytes } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { E2E_ENV } from "../../playwright.config";

/** Mirrors lib/server/lab.ts signPreview — creates an INTERNAL_TEST preview token for the e2e server. */
export function previewToken() {
  const payload = `${Date.now() + 3600_000}.${randomBytes(6).toString("base64url")}`;
  const sig = createHmac("sha256", E2E_ENV.SESSION_PEPPER).update(`preview:${payload}`).digest("base64url").slice(0, 32);
  return `${payload}.${sig}`;
}

export async function axe(page: Page, label: string) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForTimeout(350); // let entrance transitions settle so contrast is measured on final colours
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  const serious = r.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
  expect(serious.map((v) => `${label}: ${v.id} (${v.impact}) ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(" | ")}`)).toEqual([]);
  return r.violations.length;
}

export async function noHorizontalOverflow(page: Page, where = "") {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over, `horizontal overflow (px) ${where}`).toBeLessThanOrEqual(1);
}

export async function shot(page: Page, name: string) {
  await page.screenshot({ path: `screenshots/${name}.png`, fullPage: false });
}

export async function answerScalePage(page: Page, value = 5) {
  const groups = page.locator("fieldset");
  await expect(groups.first()).toBeVisible(); // wait for the (possibly new) page of questions to render
  const n = await groups.count();
  for (let i = 0; i < n; i++) {
    const g = groups.nth(i);
    const legend = (await g.locator("legend").textContent()) ?? "";
    const labels = g.locator("label");
    const count = await labels.count();
    if (legend.includes("please select 2")) await labels.nth(1).click();
    else if (count === 7) await labels.nth(value - 1).click();
    else if (count > 0) await labels.first().click();
    if (count > 0) await expect(g.locator("input:checked")).toHaveCount(1);
  }
}

export async function completeQuestionnaire(page: Page) {
  for (let guard = 0; guard < 8; guard++) {
    await answerScalePage(page);
    const btn = page.getByRole("button", { name: /^(Next|Continue to task 2|Continue|Finish)$/ });
    const label = await btn.textContent();
    await btn.click();
    if (label !== "Next") {
      await expect(page.getByText("Please answer each question on this page.")).toHaveCount(0);
      return;
    }
  }
}
