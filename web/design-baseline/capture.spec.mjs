import { test, expect } from "@playwright/test";
import { open } from "./fixture.mjs";

for (const width of [390, 1440]) {
  test(`capture at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    page.setDefaultTimeout(10000);
    await page.route("https://**", route => route.abort());
    const snap = async (name) => {
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), name).toBeLessThanOrEqual(width);
      await page.screenshot({
        path: `design-baseline/${process.env.CW_PREVIEW ? "preview" : "after"}/${width}/${name}.png`,
        fullPage: true,
        style: "nextjs-portal { display:none !important }",
      });
      await checkAccessibility(name);
    };
    const checkAccessibility = async (name) => {
      const failures = await page.evaluate(() => {
        function luminance(rgb) {
          return rgb.reduce((sum, channel, index) => {
            const v = channel / 255;
            return sum + [0.2126, 0.7152, 0.0722][index] * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
          }, 0);
        }
        const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
        const cache = new Map();
        function rgba(color) {
          if (!cache.has(color)) {
            canvas.clearRect(0, 0, 1, 1);
            canvas.fillStyle = color;
            canvas.fillRect(0, 0, 1, 1);
            cache.set(color, Array.from(canvas.getImageData(0, 0, 1, 1).data));
          }
          return cache.get(color);
        }
        const blend = (color, base) => base.map((v, i) => v + (color[i] - v) * color[3] / 255);
        const failures = [];
        for (const el of document.querySelectorAll("main *, header *, footer *")) {
          if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
          if (!Array.from(el.childNodes).some(n => n.nodeType === 3 && n.textContent.trim()) && !el.matches("input:not([type=checkbox]), textarea, select")) continue;
          if (el.matches("option") || el.closest("svg")) continue;
          const layers = [];
          for (let node = el; node; node = node.parentElement) layers.push(rgba(getComputedStyle(node).backgroundColor));
          const bg = layers.reverse().reduce((base, layer) => blend(layer, base), [255, 255, 255]);
          const fg = blend(rgba(getComputedStyle(el).color), bg);
          const levels = [luminance(bg), luminance(fg)].sort((a,b) => a-b);
          if ((levels[1] + 0.05) / (levels[0] + 0.05) < 4.5) failures.push(el.tagName + " " + el.textContent.slice(0,35));
        }
        return failures;
      });
      expect(failures, name + " text contrast").toEqual([]);
      const candidates = page.locator(':is(header,main) :is(button:not(:disabled), summary, a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]):visible');
      const controls = await candidates.all();
      const targets = [];
      for (const control of controls) {
        const usable = await control.evaluate((node) => {
          if (node.tabIndex < 0 || node.closest('[inert]')) return false;
          const label = node.matches('input[type=checkbox]') && node.labels?.[0];
          const box = (label || node).getBoundingClientRect();
          return { size: Math.min(box.height, box.width), name: node.textContent.trim().slice(0,35) || node.type };
        });
        if (!usable) continue;
        expect(usable.size, name + " target " + usable.name).toBeGreaterThanOrEqual(44);
        targets.push(control);
      }
      if (targets.length >= 2) {
        await targets[0].focus();
        for (const next of targets.slice(1)) {
          await page.keyboard.press("Tab");
          await expect(next, name + " keyboard order").toBeFocused();
          const outline = await next.evaluate(node => getComputedStyle(node).outlineStyle);
          expect(outline, name + " keyboard focus").not.toBe("none");
        }
        await page.evaluate(() => {
          document.activeElement.blur();
          window.scrollTo(0, 0);
        });
      }
    };
    if (process.env.CW_CAPTURE_SETUP) {
      await page.goto("/");
      await page.getByRole("heading", { name: "Workspace setup" }).waitFor();
      await snap("setup");
      return;
    }
    const button = (name) => page.getByRole("button", { name, exact: true });
    if (process.env.CW_PREVIEW) {
      await page.route("**/api/**", () => { throw Error("Unexpected API request"); });
      await page.goto("/design-preview");
      await expect(page.getByRole("heading", { name: "Faculty Reading Room" })).toBeVisible();
      await button("Show source").click();
      await expect(page.getByText("Assignment brief · paragraph 2")).toBeVisible();
      await button("Show source").click();
      await expect(page.getByText("Assignment brief · paragraph 2")).toBeHidden();
      await expect(page.getByLabel("Title · Disabled")).toBeDisabled();
      const layout = await page.evaluate(() => ({
        width: document.documentElement.scrollWidth,
        targets: Array.from(document.querySelectorAll("main button, main input, main select, main textarea")).every((control) => {
          const box = control.getBoundingClientRect();
          return box.width >= 44 && box.height >= 44;
        }),
      }));
      expect(layout).toEqual({ width, targets: true });
      await page.getByRole("heading", { name: "Faculty Reading Room" }).click();
      await snap("design-preview");
      return;
    }
    await page.goto("/");
    await page.getByLabel("Your email address").waitFor();
    await snap("sign-in");
    await page.route("https://privacy-test.supabase.co/auth/v1/otp**", route => route.fulfill({ json: {} }));
    await page.getByLabel("Your email address").fill("professor@example.invalid");
    await button("Send sign-in email").click();
    await page.getByText("My email includes a sign-in code").click();
    await snap("sign-in-code");
    await open(page);
    await button("Courses").waitFor();
    await snap("home");
    for (const [route, heading] of [["/tool/policy","Courses"],["/saved","Materials"],["/settings","Account settings"]]) {
      await page.goto(route);
      await page.getByRole("heading", { name: heading, exact: true }).waitFor();
      await snap(heading.toLowerCase().replace(" ", "-"));
      if (heading === "Courses") {
        await page.getByText("Manage course", { exact: true }).click();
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
    const finding = page.locator(".finding-example").filter({ hasText: "Faculty review" });
    await finding.getByRole("button", { name: "Show source" }).focus();
    for (const label of ["Apply suggested wording", "Accept", "Dismiss"]) {
      await page.keyboard.press("Tab");
      await expect(finding.getByRole("button", { name: label, exact: true })).toBeFocused();
    }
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
    await page.route("**/api/me", route => route.fulfill({ json: { role: "admin", verified: false } }));
    await page.goto("/");
    await button("Set up or verify MFA").waitFor();
    await snap("admin-verification");
    await page.unroute("**/api/me");
    await open(page, true);
    for (const section of ["Overview","Accounts","Providers","Controls","Audit"]) {
      await button(section).click();
      await snap("admin-" + section.toLowerCase());
    }
    await open(page);
    await page.route("**/api/courses", r => r.fulfill({ json: [] }));
    await page.route("**/api/materials?*", r => r.fulfill({ json: { materials: [] } }));
    await page.goto("/saved");
    await page.getByText(/No matching materials/).waitFor();
    await snap("materials-empty");
    await button("Courses").click();
    await page.getByText(/Create a course to keep/).waitFor();
    await snap("courses-empty");
    let release;
    const pause = new Promise(resolve => { release = resolve; });
    await page.route("**/api/me", async route => {
      await pause;
      await route.fulfill({ status: 503, json: { error: "Workspace temporarily unavailable" } });
    });
    await page.goto("/");
    await page.getByText("Opening workspace…").waitFor();
    await snap("workspace-loading");
    release();
    await page.getByRole("alert").filter({ hasText: /unavailable|failed|retry/i }).first().waitFor();
    await snap("workspace-error");
  });
}
