import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { open } from "../../design-baseline/fixture.mjs";

// Same synthetic flow as design-baseline/capture.spec.mjs, scanned with axe at both widths.
for (const width of [390, 1440]) {
  test(`axe scan at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    page.setDefaultTimeout(10000);
    await page.route("https://**", (route) => route.abort());
    const scan = async (name) => {
      await page.evaluate(() => document.fonts.ready);
      const { violations } = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(
        violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`),
        `${name} @${width}`,
      ).toEqual([]);
    };
    const button = (name) => page.getByRole("button", { name, exact: true });

    await page.goto("/");
    await page.getByLabel("Your email address").waitFor();
    await scan("sign-in");
    await page.getByLabel("Your email address").fill("not-an-email");
    await button("Send sign-in email").click();
    await page.getByRole("alert").first().waitFor();
    await scan("sign-in-error");
    await page.route("https://privacy-test.supabase.co/auth/v1/otp**", (r) => r.fulfill({ json: {} }));
    await page.getByLabel("Your email address").fill("professor@example.invalid");
    await button("Send sign-in email").click();
    await page.getByText("My email includes a sign-in code").click();
    await scan("sign-in-code");

    await open(page);
    await button("Courses").waitFor();
    await scan("home");
    for (const [route, heading] of [["/tool/policy", "Courses"], ["/saved", "Materials"], ["/settings", "Account settings"]]) {
      await page.goto(route);
      await page.getByRole("heading", { name: heading, exact: true }).waitFor();
      await scan(heading);
      if (heading === "Courses") {
        await page.getByText("Manage course", { exact: true }).click();
        await button("Edit").click();
        await page.getByLabel("Course name").waitFor();
        await scan("course-editor");
      }
    }
    await page.goto("/tool/rubric");
    await page.getByText("Edit manually", { exact: true }).waitFor();
    await scan("rubric-start");
    await page.goto("/#review");
    await page.reload();
    await page.getByText("Edit manually", { exact: true }).waitFor();
    await scan("review-start");
    await page.goto("/tool/assignment");
    await page.getByLabel("Assignment brief or learning goal").fill("Compare two primary sources.");
    await scan("assignment");
    await button("Redesign assignment").click();
    await button("Create rubric").click();
    await page.getByText(/80 of 100 allocated/).waitFor();
    await scan("rubric");
    await button("Review").click();
    await button("Approve revision").waitFor();
    await scan("review-finding");
    await page.locator(".finding-example").filter({ hasText: "Faculty review" }).getByRole("button", { name: "Show source" }).click();
    await scan("review-finding-source");
    await button("History").click();
    await button("Close history").waitFor();
    await scan("history");
    await button("Close history").click();
    await button("Preview").click();
    await page.getByRole("region").waitFor();
    await scan("student-preview");
    await page.getByLabel(/Instructor copy/).check();
    await scan("instructor-preview");
    await page.goto("/missing-a11y");
    await page.getByText(/couldn't find that page/).waitFor();
    await scan("404");

    await page.route("**/api/me", (r) => r.fulfill({ json: { role: "admin", verified: false } }));
    await page.goto("/");
    await button("Set up or verify MFA").waitFor();
    await scan("admin-verification");
    await page.unroute("**/api/me");
    await open(page, true);
    for (const section of ["Overview", "Accounts", "Providers", "Controls", "Audit"]) {
      await button(section).click();
      await scan("admin-" + section);
    }

    await open(page);
    await page.route("**/api/courses", (r) => r.fulfill({ json: [] }));
    await page.route("**/api/materials?*", (r) => r.fulfill({ json: { materials: [] } }));
    await page.goto("/saved");
    await page.getByText(/No matching materials/).waitFor();
    await scan("materials-empty");
    await button("Courses").click();
    await page.getByText(/Create a course to keep/).waitFor();
    await scan("courses-empty");

    let release;
    const pause = new Promise((resolve) => { release = resolve; });
    await page.route("**/api/me", async (route) => {
      await pause;
      await route.fulfill({ status: 503, json: { error: "Workspace temporarily unavailable" } });
    });
    await page.goto("/");
    await page.getByText("Opening workspace…").waitFor();
    await scan("workspace-loading");
    release();
    await page.getByRole("alert").filter({ hasText: /unavailable|failed|retry/i }).first().waitFor();
    await scan("workspace-error");

    await page.goto("/design-preview");
    await page.getByRole("heading", { name: "Faculty Reading Room" }).waitFor();
    await scan("design-preview");
  });
}
