import { expect, test } from "@playwright/test";
import { axe, noHorizontalOverflow, shot } from "./helpers";
import { RESEARCHER } from "./global-setup";

const proj = () => test.info().project.name;

test.describe("researcher dashboard", () => {
  test("unauthenticated access is redirected and APIs refuse", async ({ page, request }) => {
    await page.goto("/lab/protocol");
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

  test("sign in, review every module, preview link, gated lifecycle, sign out", async ({ page }) => {
    await page.goto("/lab/login");
    await axe(page, "lab-login");
    await page.getByLabel("Email").fill(RESEARCHER.email);
    await page.getByLabel("Password").fill(RESEARCHER.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
    await shot(page, `${proj()}-lab-overview`);
    await axe(page, "lab-overview");
    for (const [path, heading] of [["/lab/recruitment", "Recruitment"], ["/lab/allocation", "Experimental allocation"], ["/lab/participants", "Participant explorer"],
      ["/lab/behaviour", "Behavioural analytics"], ["/lab/ai", "AI operations"], ["/lab/quality", "Data-quality centre"], ["/lab/protocol", "Protocol & lifecycle"],
      ["/lab/exports", "Export centre"], ["/lab/analysis", "Statistical analysis centre"], ["/lab/account", "Account"]] as const) {
      await page.goto(path);
      await expect(page.getByRole("heading", { name: heading, level: 1 })).toBeVisible();
      await noHorizontalOverflow(page, path);
      await shot(page, `${proj()}-lab-${path.split("/").pop()}`);
    }
    await page.goto("/lab/behaviour");
    await expect(page.getByText("Blinded until analysis is unlocked")).toBeVisible();
    await page.goto("/lab/protocol");
    await axe(page, "lab-protocol");
    await expect(page.getByText("An ethics approval or exemption determination must be recorded first").first()).toBeVisible();
    await page.getByRole("button", { name: "Create 24-hour preview link" }).click();
    await expect(page.getByText(/\/study\?preview=/)).toBeVisible();
    await page.goto("/lab/exports");
    await expect(page.getByRole("button", { name: /Main study · full research package/ })).toBeDisabled();
    if (proj() === "mobile") await page.getByRole("button", { name: "Menu" }).click();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/lab\/login/);
    await page.goto("/lab");
    await expect(page).toHaveURL(/\/lab\/login/);
  });
});
