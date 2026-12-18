import { test, expect } from "@playwright/test";
import { open } from "../../design-baseline/fixture.mjs";

const WORD = "Interdisciplinary".repeat(8); // 136 characters, no break opportunity
const SENTENCE = "Compare the competing historiographical accounts of the early modern period and evaluate how each uses its primary evidence. ".repeat(4);
const NAME = `${WORD} ${SENTENCE}`;

for (const width of [390, 1440]) {
  test(`long content stays inside the page at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    page.setDefaultTimeout(10000);
    await page.route("https://**", (route) => route.abort());
    await open(page);
    const fits = async (name) => {
      const bad = await page.evaluate((limit) => {
        const out = [];
        for (const el of document.querySelectorAll("body *")) {
          if (!el.checkVisibility()) continue;
          if (el.closest("nextjs-portal,svg")) continue;
          const box = el.getBoundingClientRect();
          if (box.width && (box.right > limit + 1 || box.left < -1)) out.push(el.tagName + " " + (el.textContent || "").slice(0, 30));
        }
        // Text cut off by its own box (overflow hidden/clip or an ellipsis) would also pass the viewport test.
        const clipped = Array.from(document.querySelectorAll("body *")).filter((el) => {
          if (!el.checkVisibility() || !el.textContent.trim()) return false;
          const s = getComputedStyle(el);
          const cuts = /hidden|clip/.test(s.overflowX) || s.textOverflow === "ellipsis";
          return cuts && el.scrollWidth > el.clientWidth + 1;
        }).map((el) => el.tagName + " " + el.textContent.slice(0, 30));
        return { scroll: document.documentElement.scrollWidth, out: out.slice(0, 5), clipped: clipped.slice(0, 5) };
      }, width);
      expect(bad, `${name} @${width}`).toEqual({ scroll: width, out: [], clipped: [] });
      await page.screenshot({ path: `test-results/stress-${name}-${width}.png`, fullPage: true });
    };
    const button = (n) => page.getByRole("button", { name: n, exact: true });

    await page.route("**/api/courses", (r) => r.fulfill({ json: [{ id: "c1", dependencies: 1, rev: 1, data: { name: NAME, term: WORD } }] }));
    await page.route("**/api/materials?*", (r) => r.fulfill({ json: { materials: [{ id: "m1", tool: "assignment", title: NAME, course: "c1", status: "draft", updated: "2026-09-10T12:00:00Z" }] } }));
    await page.route("**/api/generate", (r) => {
      const b = r.request().postDataJSON();
      if (b.tool === "review") return r.fulfill({ json: { findings: [] } });
      const text = { id: "brief", kind: "text", title: NAME, content: SENTENCE + WORD };
      if (b.tool === "assignment") return r.fulfill({ json: { title: NAME, sections: [text] } });
      return r.fulfill({ json: { title: NAME, sections: [{ id: "rubric", kind: "rubric", title: "Rubric", rubric: { target: "100", criteria: [
        { points: "50", name: NAME, description: SENTENCE }, { points: "50", name: WORD } ] } }] } });
    });
    await page.route("**/api/materials/*/review", (r) => r.fulfill({ json: { id: "t", rev: 1, decisions: {}, findings: [
      { kind: "error", field: "rubric", message: SENTENCE + WORD },
      { kind: "faculty", field: "brief", message: SENTENCE, quote: SENTENCE + WORD, fix: SENTENCE + WORD },
      { kind: "suggestion", field: "brief", message: WORD, quote: WORD, fix: WORD },
    ] } }));

    await page.goto("/");
    await button("Courses").waitFor();
    await fits("home");
    await page.goto("/tool/policy");
    await page.getByRole("heading", { name: "Courses", exact: true }).waitFor();
    await expect(page.getByText(WORD).locator("visible=true").first()).toBeVisible();
    await fits("courses");
    await page.getByText("Manage course", { exact: true }).click();
    await button("Edit").click();
    await page.getByLabel("Course name").waitFor();
    await fits("course-editor");
    await page.goto("/saved");
    await page.getByRole("heading", { name: "Materials", exact: true }).waitFor();
    await expect(page.getByText(WORD).locator("visible=true").first()).toBeVisible();
    await fits("materials");
    await page.goto("/tool/assignment");
    await page.getByLabel("Assignment brief or learning goal").fill(NAME);
    await fits("assignment");
    await button("Redesign assignment").click();
    await button("Create rubric").click();
    await page.getByText(/allocated/).waitFor();
    await fits("rubric");
    await button("Review").click();
    await button("Approve revision").waitFor();
    for (const b of await page.getByRole("button", { name: "Show source" }).all()) await b.click();
    await expect(page.getByText(WORD).locator("visible=true").first()).toBeVisible();
    await fits("review");
    await button("History").click();
    await button("Close history").waitFor();
    await button("Close history").click();
    await button("Preview").click();
    await page.getByRole("region").waitFor();
    await fits("preview");
  });
}

for (const width of [390, 1440]) {
  test(`slow and failed generation keep the layout at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    page.setDefaultTimeout(10000);
    await page.route("https://**", (r) => r.abort());
    await open(page);
    const button = (n) => page.getByRole("button", { name: n, exact: true });
    const limit = () => page.evaluate(() => document.documentElement.scrollWidth);
    let fail = false;
    await page.route("**/api/generate", async (r) => {
      await new Promise((done) => setTimeout(done, 1500));
      if (fail) return r.fulfill({ status: 503, json: { error: `Generation failed. ${SENTENCE}${WORD}` } });
      return r.fulfill({ json: { title: "Brief", sections: [{ id: "brief", kind: "text", title: "Brief", content: "A brief" }] } });
    });
    await page.goto("/tool/assignment");
    await page.getByLabel("Assignment brief or learning goal").fill("Compare two primary sources.");
    await button("Redesign assignment").click();
    await expect(page.getByText(/Working · \d+s/).first()).toBeVisible();
    expect(await limit(), "busy").toBeLessThanOrEqual(width);
    await page.screenshot({ path: `test-results/stress-busy-${width}.png`, fullPage: true });
    await button("Create rubric").waitFor({ timeout: 10000 });
    fail = true;
    await button("Create rubric").click();
    await page.getByRole("alert").filter({ hasText: /Generation failed/ }).first().waitFor();
    expect(await limit(), "error").toBeLessThanOrEqual(width);
    await page.screenshot({ path: `test-results/stress-error-${width}.png`, fullPage: true });
  });
}
