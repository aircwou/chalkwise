import { expect, test } from "@playwright/test";

async function mockApp(page) {
  const generated = [];
  const saved = [];
  const unexpected = [];
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("test-initialized")) {
      localStorage.setItem("cw_draft_rubric", JSON.stringify({ course: "BUS 101", assignment_text: "Explain your reasoning", scale: "100", student_draft: "LEGACY PRIVATE DRAFT" }));
      sessionStorage.setItem("test-initialized", "1");
    }
    localStorage.setItem("cw_tour_done", "true");
    localStorage.setItem("sb-privacy-test-auth-token", JSON.stringify({
      access_token: "mock-access-token", refresh_token: "mock-refresh-token",
      token_type: "bearer", expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: { id: "test-user", email: "test@example.invalid", user_metadata: {} },
    }));
  });
  // Allow only the local app; all API, persistence and external requests are mocked.
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === "http://127.0.0.1:3100" && !url.pathname.startsWith("/api/")) return route.continue();
    if (url.pathname === "/api/materials") {
      if (route.request().method() === "GET") return route.fulfill({ json: { materials: [] } });
      const material = route.request().postDataJSON();
      saved.push(material);
      return route.fulfill({ json: { material: { ...material, id: "saved-id" } } });
    }
    if (url.pathname === "/api/generate") {
      generated.push(route.request().postDataJSON());
      return route.fulfill({ json: { title: "Generated rubric", course_name: "BUS 101", sections: [
        { id: "feedback", kind: "text", title: "Suggested Feedback", content: "Generated feedback remains editable and saveable." },
      ] } });
    }
    if (url.pathname === "/api/extract-text") return route.fulfill({ json: { text: "Uploaded student draft", truncated: false } });
    unexpected.push(route.request().url());
    return route.abort();
  });
  await page.goto("/tool/rubric");
  await expect(page.getByLabel("Optional: a student draft")).toBeVisible();
  return { generated, saved, unexpected };
}

test("pasted drafts require acknowledgment; save excludes raw draft and regeneration still works", async ({ page }) => {
  const { generated, saved, unexpected } = await mockApp(page);
  const draft = page.getByLabel("Optional: a student draft");
  await expect(draft).toHaveValue("");
  await expect(page.getByText(/Submitted student draft text, including text from uploads/)).toBeVisible();
  await draft.fill("Pasted private essay");
  await page.getByRole("button", { name: "Create my rubric", exact: true }).click();
  await expect(page.getByText(/Please read and acknowledge/)).toBeVisible();
  expect(generated).toHaveLength(0);
  const acknowledgment = page.getByRole("checkbox", { name: /I understand the provider disclosure/ });
  await acknowledgment.check();
  await page.getByRole("button", { name: "Create my rubric", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Generated rubric" })).toBeVisible();
  expect(generated).toHaveLength(1);
  expect(generated[0].inputs.student_draft).toBe("Pasted private essay");
  expect(generated[0].draft_privacy_acknowledged).toBe(true);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("cw_draft_rubric")));
  expect(stored.student_draft).toBeUndefined();
  expect(stored.assignment_text).toBe("Explain your reasoning");
  await page.getByRole("button", { name: "Save to My Materials", exact: true }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved to My Saved Materials.")).toBeVisible();
  expect(saved).toHaveLength(1);
  expect(saved[0].inputs.student_draft).toBeUndefined();
  expect(saved[0].sections[0].content).toContain("Generated feedback");
  await page.getByRole("button", { name: "Make a fresh version" }).click();
  await expect(page.getByRole("heading", { name: "Generated rubric" })).toBeVisible();
  expect(generated).toHaveLength(2);
  expect(generated[1].inputs.student_draft).toBe("Pasted private essay");
  expect(unexpected).toEqual([]);
});

test("edits and uploaded draft text reset acknowledgment and do not persist", async ({ page }) => {
  const { generated, unexpected } = await mockApp(page);
  const draft = page.getByLabel("Optional: a student draft");
  const acknowledgment = page.getByRole("checkbox", { name: /I understand the provider disclosure/ });
  await draft.fill("First draft");
  await acknowledgment.check();
  await draft.fill("Edited draft");
  await expect(acknowledgment).not.toBeChecked();
  await acknowledgment.check();
  await page.locator('input[type="file"]').nth(1).setInputFiles({ name: "draft.txt", mimeType: "text/plain", buffer: Buffer.from("Uploaded student draft") });
  await expect(draft).toHaveValue("Uploaded student draft");
  await expect(acknowledgment).not.toBeChecked();
  await page.getByRole("button", { name: "Create my rubric", exact: true }).click();
  expect(generated).toHaveLength(0);
  await acknowledgment.check();
  await page.getByRole("button", { name: "Create my rubric", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Generated rubric" })).toBeVisible();
  expect(generated[0].inputs.student_draft).toBe("Uploaded student draft");
  await page.reload();
  await expect(draft).toHaveValue("");
  await expect(page.getByLabel("Assignment description or learning goal")).toHaveValue("Explain your reasoning");
  expect(unexpected).toEqual([]);
});

test("empty drafts need no acknowledgment and rapid submits send one request", async ({ page }) => {
  const { generated, unexpected } = await mockApp(page);
  await page.getByLabel("Optional: a student draft").fill(" \n\t ");
  await expect(page.getByRole("checkbox", { name: /I understand the provider disclosure/ })).toHaveCount(0);
  await page.locator("form").evaluate((form) => {
    form.requestSubmit();
    form.requestSubmit();
  });
  await expect(page.getByRole("heading", { name: "Generated rubric" })).toBeVisible();
  expect(generated).toHaveLength(1);
  expect(generated[0].draft_privacy_acknowledged).toBe(false);
  expect(unexpected).toEqual([]);
});
