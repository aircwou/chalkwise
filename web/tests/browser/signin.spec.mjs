import { expect, test } from "@playwright/test";

test("email sign-in explains the link and keeps code entry optional", async ({ page }) => {
  const requests = [];
  await page.route("https://privacy-test.supabase.co/auth/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    requests.push({ path, body: route.request().postDataJSON() });
    if (path === "/auth/v1/otp") return route.fulfill({ json: {} });
    return route.fulfill({ status: 403, json: { message: "Expired test code" } });
  });

  await page.goto("/");
  await page.getByLabel("Your email address").fill("teacher@example.invalid");
  await page.getByRole("button", { name: "Send sign-in email" }).click();
  await expect(page.getByRole("status")).toContainText("If it contains a sign-in link, click it to continue.");

  const code = page.getByLabel("Code from the email");
  await expect(code).toBeHidden();
  expect(requests.map(({ path }) => path)).toEqual(["/auth/v1/otp"]);

  await page.getByText("My email includes a sign-in code").click();
  await code.fill("123456");
  await page.getByRole("button", { name: "Sign in with this code" }).click();
  await expect(page.getByText(/That code didn't work/)).toBeVisible();
  expect(requests[1]).toMatchObject({
    path: "/auth/v1/verify",
    body: { email: "teacher@example.invalid", token: "123456", type: "email" },
  });
});
