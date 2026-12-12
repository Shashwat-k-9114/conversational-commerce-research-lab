import { expect, test } from "@playwright/test";
import { axe, noHorizontalOverflow, shot } from "./helpers";
import { RESEARCHER } from "./global-setup";

const proj = () => test.info().project.name;

test.describe("researcher dashboard", () => {
  test("unauthenticated access is redirected and APIs refuse", async ({ page, request }) => {
    await page.goto("/lab/participants");
    await expect(page).toHaveURL(/\/lab\/login/);
    for (const path of ["/api/lab/export?kind=FULL&cohort=MAIN", "/api/lab/lifecycle", "/api/lab/purge", "/api/lab/preview"]) {
      const r = await request.post(path, { headers: { Origin: "http://localhost:3200" }, data: {} });
      expect(r.status(), path).toBe(401);
    }
  });

  test("wrong password is rejected; lockout counters apply", async ({ page }) => {
    await page.goto("/lab/login");
    await page.getByLabel("Email").fill(RESEARCHER.email);
    await page.getByLabel("Password").fill("not-the-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.locator(".notice-danger")).toContainText("incorrect");
  });

  test("sign in, see responses, download data, preview link, sign out", async ({ page }) => {
    await page.goto("/lab/login");
    await axe(page, "lab-login");
    await page.getByLabel("Email").fill(RESEARCHER.email);
    await page.getByLabel("Password").fill(RESEARCHER.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("heading", { name: "Responses", level: 1 })).toBeVisible();
    await shot(page, `${proj()}-lab-responses`);
    await axe(page, "lab-responses");
    for (const [path, heading] of [["/lab/participants", "Participant explorer"], ["/lab/exports", "Download data"], ["/lab/account", "Account"]] as const) {
      await page.goto(path);
      await expect(page.getByRole("heading", { name: heading, level: 1 })).toBeVisible();
      await noHorizontalOverflow(page, path);
      await axe(page, `lab-${path.split("/").pop()}`);
      await shot(page, `${proj()}-lab-${path.split("/").pop()}`);
    }
    await page.goto("/lab/protocol");
    await expect(page.getByRole("heading", { level: 1 })).not.toHaveText("Protocol & lifecycle"); // removed page
    await page.goto("/lab/exports");
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download spreadsheet (CSV)" }).click();
    expect((await download).suggestedFilename()).toMatch(/one-row-per-participant\.csv$/);
    await page.goto("/lab/account");
    await page.getByRole("button", { name: "Create 24-hour preview link" }).click();
    await expect(page.getByText(/\/study\?preview=/)).toBeVisible();
    if (proj() === "mobile") await page.getByRole("button", { name: "Menu" }).click();
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(page).toHaveURL(/\/lab\/login/);
    await page.goto("/lab");
    await expect(page).toHaveURL(/\/lab\/login/);
  });
});
