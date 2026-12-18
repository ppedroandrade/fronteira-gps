import { expect, test } from "@playwright/test";

const EMAIL = process.env.E2E_ADMIN_EMAIL ?? "e2e-admin@fronteira.test";
const PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? "e2e-senha-forte-123";

test.describe("painel administrativo", () => {
  test("sem sessão, /admin redireciona para o login", async ({ page }) => {
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin\/login$/);
  });

  test("API do painel exige autenticação", async ({ request }) => {
    const res = await request.get("/api/admin/restrictions");
    expect(res.status()).toBe(401);
  });

  test("login válido abre o painel de restrições", async ({ page }) => {
    await page.goto("/admin/login");
    await page.getByTestId("admin-email").fill(EMAIL);
    await page.getByTestId("admin-password").fill(PASSWORD);
    await page.getByTestId("admin-submit").click();
    await expect(page.getByTestId("new-restriction")).toBeVisible();
  });

  test("senha errada mantém no login", async ({ page }) => {
    await page.goto("/admin/login");
    await page.getByTestId("admin-email").fill(EMAIL);
    await page.getByTestId("admin-password").fill("senha-errada-000");
    await page.getByTestId("admin-submit").click();
    await expect(page).toHaveURL(/\/admin\/login/);
    await expect(page.getByTestId("new-restriction")).toHaveCount(0);
  });
});
