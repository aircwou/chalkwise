import { expect, test } from "@playwright/test";
async function open(page, admin = false) {
  await page.addInitScript(() => {
    localStorage.setItem(
      "cw_draft_rubric",
      JSON.stringify({ student_draft: "PRIVATE" }),
    );
    localStorage.setItem(
      "sb-privacy-test-auth-token",
      JSON.stringify({
        access_token: "test-token",
        refresh_token: "mock",
        expires_at: Date.now() / 1000 + 3600,
        user: { id: "test", email: "test@example.invalid" },
      }),
    );
  });
  const calls = [],
    saved = [];
  await page.route("**/api/**", async (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname;
    const b = path === "/api/extract-text" ? null : req.postDataJSON();
    const reply = (json) => route.fulfill({ json });
    if (path === "/api/me")
      return reply(
        admin
          ? { role: "admin", verified: true }
          : {
              role: "professor",
              profile: {},
              policy: { drafts: true, draftProviders: ["gemini"], version: 1 },
            },
      );
    if (path === "/api/admin")
      return reply({
        settings: {
          version: 1,
          paused: true,
          models: {},
          routes: {},
          domains: [],
          disabled: [],
        },
        history: [],
        accounts: [],
        stats: { failures: 0 },
        audit: [],
      });
    if (path === "/api/courses") return reply([]);
    if (path === "/api/extract-text")
      return reply({ text: "Uploaded private draft" });
    if (path === "/api/generate") {
      calls.push(b);
      if (b.tool === "feedback") return reply({ text: "Private quotation" });
      if (b.tool === "review") return reply({ findings: [] });
      if (b.tool === "assignment")
        return reply({
          title: "New brief",
          sections: [
            {
              id: "brief",
              kind: "text",
              title: "Brief",
              content: "A student brief",
            },
            {
              id: "questions",
              kind: "text",
              title: "Instructor notes",
              content: "PRIVATE NOTES",
            },
          ],
        });
      return reply({
        title: "Rubric",
        sections: [
          {
            id: "rubric",
            kind: "rubric",
            title: "Rubric",
            rubric: {
              target: "100",
              criteria: Array.from({ length: 4 }, () => ({
                points: "20",
                name: "Evidence",
              })),
            },
          },
        ],
      });
    }
    if (path.endsWith("/review"))
      return reply({
        id: "test",
        rev: b.rev,
        decisions: {},
        findings: [
          { kind: "error", field: "rubric", message: "Add 20 points." },
        ],
      });
    if (path.startsWith("/api/materials")) {
      if (req.method() === "GET") return reply({ materials: [] });
      saved.push(b);
      return reply({ ...b, status: "draft", rev: (b.rev || 0) + 1 });
    }
    return route.abort();
  });
  await page.goto("/");
  return { calls, saved };
}
test("professor creates, catches a mismatch and exports only public sections", async ({
  page,
}) => {
  await open(page);
  await page.getByRole("button", { name: /Design an assignment/ }).click();
  await page.getByLabel("Assignment brief or learning goal").fill("Original");
  await page.getByText("Redesign assignment", { exact: true }).click();
  await page.getByText("Create rubric", { exact: true }).click();
  await expect(
    page.getByText("80 of 100 allocated. Add 20 points."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Review", exact: true }).click();
  await expect(page.getByText("Approve revision")).toBeDisabled();
  await page.getByText("Preview", { exact: true }).click();
  await expect(page.getByRole("region")).toContainText("A student brief");
  await expect(page.getByRole("region")).not.toContainText("PRIVATE NOTES");
  await page.getByLabel(/Instructor copy/).check();
  await expect(page.getByRole("region")).toContainText("PRIVATE NOTES");
});
test("draft consent resets after paste or upload and neither draft nor feedback is autosaved", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const { calls, saved } = await open(page);
  await page.getByRole("button", { name: /Create a rubric/ }).click();
  await page.getByText("Edit manually").click();
  await page.getByText("Private formative feedback").click();
  const draft = page.getByRole("textbox", {
      name: "Student draft",
      exact: true,
    }),
    consent = page.getByLabel(/I acknowledge/),
    send = page.getByText("Suggest feedback");
  await draft.fill("PRIVATE");
  await expect(send).toBeDisabled();
  await consent.check();
  await send.click();
  await expect(page.getByLabel(/Review feedback/)).toHaveValue(
    "Private quotation",
  );
  await draft.fill("Another draft");
  await expect(consent).not.toBeChecked();
  await consent.check();
  page.once("dialog", (d) => d.accept());
  await page
    .locator("input[type=file]")
    .last()
    .setInputFiles({
      name: "sample.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("Uploaded private draft"),
    });
  await expect(consent).not.toBeChecked();
  await expect(page.getByText(/Revision 1/)).toBeVisible();
  expect(calls[0].draft_privacy_acknowledged).toBe(true);
  expect(JSON.stringify(saved)).not.toMatch(/private/i);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toMatch(
    /PRIVATE/,
  );
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
});
test("metadata-only portal", async ({ page }) => {
  await open(page, true);
  await expect(
    page.getByRole("heading", { name: "Super Admin" }),
  ).toBeVisible();
  await page.getByText("Accounts", { exact: true }).click();
  await expect(page.getByText("Authorize invitation")).toBeVisible();
  await page.getByText("Controls", { exact: true }).click();
  await expect(page.getByText("Emergency pause")).toBeDisabled();
  await expect(page.getByText("Materials")).toHaveCount(0);
});
test("course stays attached while another workspace opens during generation", async ({
  page,
}) => {
  const { saved } = await open(page);
  await page.route("**/api/courses", (r) =>
    r.fulfill({
      json: ["101", "201"].map((id) => ({
        id,
        data: { name: "BUS " + id, term: "Fall" },
        rev: 1,
      })),
    }),
  );
  await page.getByRole("button", { name: "Courses", exact: true }).click();
  await page
    .getByRole("button", { name: "Design an assignment", exact: true })
    .first()
    .click();
  await page
    .getByLabel("Assignment brief or learning goal")
    .fill("Original BUS 101");
  let resume;
  const delay = new Promise((resolve) => (resume = resolve));
  await page.route("**/api/generate", async (r) => {
    await delay;
    await r.fallback();
  });
  const request = page.waitForRequest("**/api/generate");
  await page.getByText("Redesign assignment", { exact: true }).click();
  await request;
  await page.getByText(/Using BUS 101/).click();
  await page.getByLabel("Switch course workspace").selectOption("201");
  resume();
  await expect(page.getByText(/Using BUS 201/)).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: "Assignment brief or learning goal" }),
  ).toHaveValue("");
  await expect.poll(() => saved.length).toBe(2);
  expect(saved.every((x) => x.course === "101")).toBeTruthy();
  await page.getByRole("button", { name: "Home", exact: true }).click();
  await page
    .getByRole("button", { name: /Design an assignment · BUS 101/ })
    .click();
  await expect(
    page.getByRole("textbox", { name: "Brief", exact: true }),
  ).toHaveValue("A student brief");
});
test("failed autosave keeps edits in the tab for retry", async ({ page }) => {
  await open(page);
  await page.route("**/api/materials", (route) => route.abort(), { times: 1 });
  await page.getByRole("button", { name: /Review an assessment/ }).click();
  const input = page.getByRole("textbox", {
    name: "Assignment brief or learning goal",
  });
  await input.fill("Unsaved text");
  await expect(page.getByText("Unsaved · Retry")).toBeVisible();
  await expect(input).toHaveValue("Unsaved text");
  await page.getByText("Retry save").click();
  await expect(page.getByText(/Draft · Saved/)).toBeVisible();
});
