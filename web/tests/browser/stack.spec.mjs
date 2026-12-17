import { expect, test } from "@playwright/test";
test.skip(
  !process.env.CW_BROWSER_STACK,
  "Run tests/browser_stack.py against a disposable local PostgreSQL instance",
);
async function login(page, n) {
  await page.addInitScript(
    (n) =>
      localStorage.setItem(
        "sb-privacy-test-auth-token",
        JSON.stringify({
          access_token: "fixture-" + n,
          refresh_token: "test",
          token_type: "bearer",
          expires_at: Date.now() / 1000 + 3600,
          user: { id: "test" + n, email: "test@example.invalid" },
        }),
      ),
    n,
  );
  await page.route("https://**", (r) => r.abort());
  await page.goto("/");
}
test("full professor path with physical database and DOCX export", async ({
  page,
}) => {
  test.setTimeout(60000);
  await login(page, 0);
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page
    .getByRole("button", { name: /Example.*Legacy/ })
    .first()
    .waitFor();
  await page.screenshot({ path: "test-results/workspace.png" });
  await button("Courses").click();
  await button("New course").click();
  await page.getByLabel("Course name").fill("BUS 101");
  await page.getByLabel("Term", { exact: true }).fill("Fall");
  await button("Save course").click();
  await button("Design an assignment").click();
  await page
    .getByLabel("Assignment brief or learning goal")
    .fill("Compare local pricing");
  await button("Redesign assignment").click();
  await button("Create rubric").click();
  await expect(page.getByText(/80 of 100 allocated/)).toBeVisible();
  await page.screenshot({ path: "test-results/editor.png" });
  await button("Review").click();
  await expect(button("Approve revision")).toBeDisabled();
  await page.getByRole("textbox", { name: "Passing rule" }).fill("50 points");
  await page
    .getByRole("textbox", { name: "Points", exact: true })
    .first()
    .fill("40");
  await button("Review").click();
  await page.getByLabel(/I acknowledge the unavailable/).check();
  await button("Approve revision").click();
  await expect(page.getByText(/Approved revision/)).toBeVisible();
  await button("Preview").click();
  await expect(page.getByRole("region")).not.toContainText("PRIVATE");
  const download = page.waitForEvent("download");
  await button("Word").click();
  expect((await download).suggestedFilename()).toMatch(/docx$/);
  await page.reload();
  await page
    .getByRole("button", { name: /Pricing.*BUS 101/ })
    .first()
    .click();
  await expect(page.getByText(/Approved · Saved/)).toBeVisible();
  await button("History").click();
  await page
    .locator("summary")
    .filter({ hasText: /Revision 1\b/ })
    .first()
    .click();
  await button("Restore as draft").click();
  await expect(page.getByText(/Draft · Saved/)).toBeVisible();
});
test("admin changes controls without access to faculty documents", async ({
  page,
}) => {
  await login(page, 2);
  await page.getByText("Controls", { exact: true }).click();
  await page.getByLabel("Daily budget", { exact: true }).fill("55");
  await page.getByText("Preview changes", { exact: true }).click();
  await page.getByText("Apply changes", { exact: true }).click();
  await expect(page.getByText("Operation completed.")).toBeVisible();
  await page.getByText("Audit", { exact: true }).click();
  await expect(page.getByText(/settings · settings/)).toBeVisible();
  await expect(page.getByText("BUS 101")).toHaveCount(0);
});
test("two tabs cannot overwrite a newer edit", async ({ page, context }) => {
  const other = await context.newPage();
  for (const p of [page, other]) {
    await login(p, 0);
    await p
      .getByRole("button", { name: /Example.*Legacy/ })
      .first()
      .click();
    await expect(p.getByRole("textbox", { name: "Title" })).toBeVisible();
  }
  await page.getByRole("textbox", { name: "Title" }).fill("Newer title");
  await expect(page.getByText(/Revision 2 · Draft · Saved/)).toBeVisible({
    timeout: 10000,
  });
  await other.getByRole("textbox", { name: "Title" }).fill("Concurrent update");
  await expect(other.getByText("Reload", { exact: true })).toBeVisible({
    timeout: 10000,
  });
  await other.getByRole("button", { name: "Save as copy" }).click();
  await expect(other.getByRole("textbox", { name: "Title" })).toHaveValue(
    "Concurrent update copy",
  );
  await expect(page.getByRole("textbox", { name: "Title" })).toHaveValue(
    "Newer title",
  );
});
