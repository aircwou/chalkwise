export async function open(page, admin = false) {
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
          draftProviders: [], domains: [],
          disabled: [],
        },
        credentials: [], history: [],
        accounts: [],
        stats: { failures: 0 },
        audit: [],
      });
    if (path === "/api/courses") return reply([{ id: "seminar", dependencies: 1, rev: 1, data: { name: "Historical Methods", term: "Autumn" } }]);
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
    if (path.endsWith("/history")) return reply([{ rev: 1, at: "2026-09-10T12:00:00Z" }]);
    if (path.endsWith("/review"))
      return reply({
        id: "test",
        rev: b.rev,
        decisions: {},
        findings: [
          { kind: "error", field: "rubric", message: "Add 20 points." },
          { kind: "faculty", field: "brief", message: "Specify the evidence students should use.", quote: "A student brief", fix: "Compare two accounts and cite one passage from each." },
        ],
      });
    if (path.startsWith("/api/materials")) {
      if (req.method() === "GET") return reply({ materials: [{ id: "sample", tool: "assignment", title: "Primary source comparison", course: "seminar", status: "draft", updated: "2026-09-10T12:00:00Z" }] });
      saved.push(b);
      return reply({ ...b, status: "draft", rev: (b.rev || 0) + 1 });
    }
    return route.abort();
  });
  await page.goto("/");
  return { calls, saved };
}

