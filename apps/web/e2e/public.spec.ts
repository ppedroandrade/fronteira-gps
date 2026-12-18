import { expect, test } from "@playwright/test";

// Ponto na malha SIMULADA: Rua Simulada 3, entre as colunas 0 e 1.
const ORIGIN = { longitude: -54.6195, latitude: -25.5173 };

test.describe("experiência pública", () => {
  test("carrega mapa, seletor de sentido e avisos de transparência", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("map")).toBeVisible();
    await expect(page.getByTestId("dir-to_brazil")).toBeVisible();
    await expect(page.getByTestId("dir-to_paraguay")).toBeVisible();
    await expect(page.getByTestId("chip-realtime")).toBeVisible();

    const meta = await (await page.request.get("/api/meta")).json();
    if (meta.graph?.kind === "simulated") {
      await expect(page.getByTestId("banner-simulated")).toBeVisible();
    }
  });

  test("com localização autorizada, mostra ao menos uma rota até o acesso", async ({ page, context }) => {
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation(ORIGIN);
    await page.goto("/");
    await page.getByTestId("dir-to_brazil").click();
    const useLocation = page.getByTestId("use-location");
    if (await useLocation.isVisible().catch(() => false)) await useLocation.click();
    await expect(page.getByTestId("route-card").first()).toBeVisible({ timeout: 30_000 });
  });

  test("API de rotas rejeita origem fora da área", async ({ request }) => {
    const res = await request.post("/api/routes", {
      data: { origin: [-46.63, -23.55], direction: "to_brazil" },
    });
    expect(res.status()).toBe(422);
  });
});
