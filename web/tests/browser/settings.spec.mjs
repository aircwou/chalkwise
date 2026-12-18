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

// Reaches `target` with Tab alone; a control the keyboard cannot reach fails the test.
async function tabTo(page, target, max = 80) {
  for (let i = 0; i < max; i++) {
    if (await target.evaluate((n) => n === document.activeElement)) return;
    await page.keyboard.press("Tab");
  }
  await expect(target).toBeFocused();
}

test("keyboard alone signs in, opens a course, reviews a finding, accepts and dismisses it", async ({ page }) => {
  page.setDefaultTimeout(10000);
  await page.route("https://**", (r) => r.abort());
  await page.route("https://privacy-test.supabase.co/auth/v1/otp**", (r) => r.fulfill({ json: {} }));
  await page.goto("/");
  const email = page.getByLabel("Your email address");
  await email.waitFor();
  await tabTo(page, page.getByRole("link", { name: "Skip to main content" }));
  await tabTo(page, email);
  await page.keyboard.type("professor@example.invalid");
  await tabTo(page, button(page, "Send sign-in email"));
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();

  await open(page);
  await button(page, "Courses").waitFor();
  await page.route("**/decision", (r) => r.fulfill({ json: {} }));
  await tabTo(page, button(page, "Courses"));
  await page.keyboard.press("Enter");
  await tabTo(page, page.getByText("Manage course", { exact: true }));
  await page.keyboard.press("Enter");
  await expect(button(page, "Edit")).toBeVisible();
  await tabTo(page, button(page, "Design an assignment"));
  await page.keyboard.press("Enter");
  const brief = page.getByLabel("Assignment brief or learning goal");
  await tabTo(page, brief);
  await page.keyboard.type("Compare two primary sources.");
  await tabTo(page, button(page, "Redesign assignment"));
  await page.keyboard.press("Enter");
  await tabTo(page, button(page, "Create rubric"));
  await page.keyboard.press("Enter");
  await page.getByText(/80 of 100 allocated/).waitFor();
  await tabTo(page, button(page, "Review"));
  await page.keyboard.press("Enter");
  await button(page, "Approve revision").waitFor();
  const finding = page.locator(".finding-example").filter({ hasText: "Faculty review" });
  await tabTo(page, finding.getByRole("button", { name: "Show source" }));
  await page.keyboard.press("Enter");
  await expect(finding.getByText(/paragraph|source/i).first()).toBeVisible();
  await tabTo(page, finding.getByRole("button", { name: "Accept", exact: true }));
  await page.keyboard.press("Enter");
  await expect(finding.getByText("Decision · Accept")).toBeVisible();
  await tabTo(page, finding.getByRole("button", { name: "Dismiss", exact: true }));
  await page.keyboard.press("Enter");
  await expect(finding.getByText("Decision · Dismiss")).toBeVisible();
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
    const fits = async (name) =>
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${name} @${w}`).toBeLessThanOrEqual(w);
    await surfaces(page, fits);
    await page.goto("/tool/assignment");
    await page.getByLabel("Assignment brief or learning goal").fill("Compare two primary sources.");
    await button(page, "Redesign assignment").click();
    await button(page, "Create rubric").click();
    await page.getByText(/80 of 100 allocated/).waitFor();
    await fits("rubric");
    await button(page, "Review").click();
    await button(page, "Approve revision").waitFor();
    for (const show of await page.getByRole("button", { name: "Show source" }).all()) await show.click();
    await fits("review findings");
  });
}
