import { test, expect } from "@nuxt/test-utils/playwright";

test.beforeEach(async ({ goto }) => {
  await goto("/sign-in", { waitUntil: "hydration" });
});

test("пользователь может авторизоваться", async ({ page }) => {
  await page.getByLabel("Почта").fill("test@test.ru");
  await page.getByLabel("Пароль").fill("testtesttest");

  const responsePromise = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/auth/sign-in" &&
      response.request().method() === "POST",
  );

  await page.getByRole("button", { name: "Войти", exact: true }).click();

  const response = await responsePromise;
  expect(response.status()).toBe(200);

  await expect(page).toHaveURL("/app");
});
