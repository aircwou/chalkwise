import { test, expect } from "@playwright/test";
import { open } from "../../design-baseline/fixture.mjs";

const button = (page, name) => page.getByRole("button", { name, exact: true });
const surfaces = async (page, check) => {
  await page.goto("/");
  await button(page, "Courses").waitFor();
  await check("home");
  for (const [route, heading] of [["/tool/policy", "Courses"], ["/saved", "Materials"], ["/settings", "Account settings"], ["/tool/rubric", "Rubric"]]) {
    await page.goto(route);
    await page.getByRole("heading").first().waitFor();
    await check(route);
  }
};

test("keyboard alone signs in, reviews a finding and accepts it", async ({ page }) => {
  page.setDefaultTimeout(10000);
  await page.route("https://**", (r) => r.abort());
  await page.route("https://privacy-test.supabase.co/auth/v1/otp**", (r) => r.fulfill({ json: {} }));
  await page.goto("/");
  await page.getByLabel("Your email address").focus();
  await page.keyboard.type("professor@example.invalid");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();

  await open(page);
  await button(page, "Courses").waitFor();
  await page.goto("/tool/assignment");
  await page.getByLabel("Assignment brief or learning goal").fill("Compare two primary sources.");
  await button(page, "Redesign assignment").click();
  await button(page, "Create rubric").click();
  await page.getByText(/80 of 100 allocated/).waitFor();
  await page.route("**/decision", (r) => r.fulfill({ json: {} }));
  await button(page, "Review").focus();
  await page.keyboard.press("Enter");
  await button(page, "Approve revision").waitFor();
  const finding = page.locator(".finding-example").filter({ hasText: "Faculty review" });
  await finding.getByRole("button", { name: "Show source" }).focus();
  await page.keyboard.press("Enter");
  await expect(finding.getByText(/paragraph|source/i).first()).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(finding.getByRole("button", { name: "Apply suggested wording", exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(finding.getByRole("button", { name: "Accept", exact: true })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(finding.getByText("Decision · Accept")).toBeVisible();
});

test("reduced motion disables every transition and animation", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("https://**", (r) => r.abort());
  await open(page);
  await button(page, "Courses").waitFor();
  const moving = await page.evaluate(() =>
    Array.from(document.querySelectorAll("body *")).filter((el) => {
      const s = getComputedStyle(el);
      return s.animationName !== "none" || s.transitionDuration.split(",").some((d) => parseFloat(d) > 0);
    }).length);
  expect(moving).toBe(0);
});

// 720x450 is 1440px at 200% zoom; 320x256 is the WCAG reflow case (400%).
for (const [w, h] of [[720, 450], [320, 256]]) {
  test(`no horizontal scroll at ${w}px wide`, async ({ page }) => {
    page.setDefaultTimeout(10000);
    await page.setViewportSize({ width: w, height: h });
    await page.route("https://**", (r) => r.abort());
    await open(page);
    await surfaces(page, async (name) => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${name} @${w}`).toBeLessThanOrEqual(w);
    });
  });
}
