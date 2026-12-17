import { test, expect } from "@playwright/test";
import { open } from "./fixture.mjs";

for (const width of [390, 1440]) {
  test(`capture at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    page.setDefaultTimeout(10000);
    const snap = async (name) => {
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({
        path: `design-baseline/${process.env.CW_PREVIEW ? "preview" : "before"}/${width}/${name}.png`,
        fullPage: true,
        style: "nextjs-portal { display:none !important }",
      });
    };
    const button = (name) => page.getByRole("button", { name, exact: true });
    if (process.env.CW_PREVIEW) {
      await page.route("**/api/**", () => { throw Error("Unexpected API request"); });
      await page.goto("/design-preview");
      await expect(page.getByRole("heading", { name: "Faculty Reading Room" })).toBeVisible();
      await snap("design-preview");
      return;
    }
    await page.goto("/");
    await page.getByLabel("Your email address").waitFor();
    await snap("sign-in");
    await open(page);
    await button("Courses").waitFor();
    await snap("home");
    for (const [route, heading] of [["/tool/policy","Courses"],["/saved","Materials"],["/settings","Account settings"]]) {
      await page.goto(route);
      await page.getByRole("heading", { name: heading, exact: true }).waitFor();
      await snap(heading.toLowerCase().replace(" ", "-"));
      if (heading === "Courses") {
        await button("Edit").click();
        await page.getByLabel("Course name").waitFor();
        await snap("course-editor");
      }
    }
    await page.goto("/tool/rubric");
    await page.getByText("Edit manually", { exact: true }).waitFor();
    await snap("rubric-start");
    await page.goto("/#review");
    await page.reload();
    await page.getByText("Edit manually", { exact: true }).waitFor();
    await snap("review-start");
    await page.goto("/tool/assignment");
    await page.getByLabel("Assignment brief or learning goal").fill("Compare two primary sources.");
    await snap("assignment");
    await button("Redesign assignment").click();
    await button("Create rubric").click();
    await page.getByText(/80 of 100 allocated/).waitFor();
    await snap("rubric");
    await button("Review").click();
    await button("Approve revision").waitFor();
    await snap("review-finding");
    await button("History").click();
    await button("Close history").waitFor();
    await snap("history");
    await button("Close history").click();
    await button("Preview").click();
    await page.getByRole("region").waitFor();
    await snap("student-preview");
    await page.getByLabel(/Instructor copy/).check();
    await snap("instructor-preview");
    await page.goto("/missing-design-baseline");
    await page.getByText(/couldn't find that page/).waitFor();
    await snap("404");
    await open(page, true);
    for (const section of ["Overview","Accounts","Providers","Controls","Audit"]) {
      await button(section).click();
      await snap("admin-" + section.toLowerCase());
    }
  });
}

