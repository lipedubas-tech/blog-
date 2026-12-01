import { test, expect } from "@playwright/test";
import { fixture } from "./support.mjs";
import { createServer } from "node:net";
async function freePort() {
  const s = createServer();
  await new Promise((r) => s.listen(0, "127.0.0.1", r));
  const port = s.address().port;
  await new Promise((r) => s.close(r));
  return port;
}
test("escrever, salvar, confirmar, ler em sessão anônima e retirar", async ({
  page,
  browser,
}) => {
  const f = await fixture(await freePort()),
    reader = await browser.newContext({ viewport: page.viewportSize() });
  try {
    await page.goto(f.base + "/studio/");
    await page.getByLabel("E-mail").fill(f.email);
    await page.getByLabel("Senha").fill(f.password);
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await page.getByRole("button", { name: "Criar escrito" }).click();
    await page
      .getByLabel("Título", { exact: true })
      .fill("Ensaio de verificação");
    await page.getByLabel("Forma").selectOption("Ensaio");
    await page
      .getByRole("textbox", { name: "Texto", exact: true })
      .fill("Parágrafo de teste.");
    await page.getByLabel("Comentários abertos").check();
    await expect(page.getByRole("status")).toContainText("salva");
    await page.getByRole("button", { name: "Prévia celular" }).click();
    await expect(page.locator(".preview")).toContainText("Parágrafo de teste.");
    const anon = await reader.newPage();
    await anon.goto(f.base);
    await expect(
      anon.getByText("Nenhuma publicação disponível."),
    ).toBeVisible();
    if (process.env.VISUAL_OUTPUT)
      await anon.screenshot({
        path:
          process.env.VISUAL_OUTPUT +
          "/home-" +
          page.viewportSize().width +
          ".png",
      });
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Publicar esta revisão" }).click();
    await expect(page.getByRole("status")).toContainText("publicada");
    await anon.reload();
    await anon.locator("#posts a").click();
    await expect(anon.locator("#reader h2")).toHaveText(
      "Ensaio de verificação",
    );
    await anon.getByRole("button", { name: "Anotar parágrafo" }).click();
    await anon
      .getByLabel("Mensagem", { exact: true })
      .fill("Leitura de teste <b>literal</b>");
    await anon.getByRole("button", { name: "Enviar comentário" }).click();
    await expect(anon.locator(".thread p")).toHaveText(
      "Leitura de teste <b>literal</b>",
    );
    await expect(anon.locator(".thread b")).toHaveCount(0);
    for (const tab of [anon, page])
      expect(
        await tab.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBeTruthy();
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Retirar publicação" }).click();
    await expect(page.getByRole("status")).toContainText("retirada");
    await anon.reload();
    await expect(anon.locator("#reader h2")).toHaveText(
      "Publicação indisponível",
    );
  } finally {
    await reader.close();
    await f.close();
  }
});
test("galeria privada, revisão de design e modelo reutilizável", async ({
  page,
}) => {
  const f = await fixture(await freePort());
  try {
    await page.goto(f.base + "/studio/");
    await page.getByLabel("E-mail").fill(f.email);
    await page.getByLabel("Senha").fill(f.password);
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await page.getByRole("button", { name: "Mídia", exact: true }).click();
    await page
      .getByLabel("Adicionar imagem")
      .setInputFiles("public/assets/horizonte.webp");
    await expect(page.getByRole("status")).toContainText("WebP");
    await page.getByRole("button", { name: "Escritos", exact: true }).click();
    await page.getByRole("button", { name: "Criar escrito" }).click();
    await page.getByLabel("Forma").selectOption("Galeria");
    await page.getByLabel("Bloco", { exact: true }).selectOption("Galeria");
    await page.getByRole("button", { name: "Adicionar bloco" }).click();
    await page
      .getByRole("textbox", { name: "Galeria", exact: true })
      .fill("Estudo da paisagem");
    const images = page.getByLabel("Mídia privada");
    await images.selectOption({ index: 0 });
    await page.getByRole("button", { name: "Prévia celular" }).click();
    await expect(page.locator(".preview img")).toBeVisible();
    expect(
      await page
        .locator(".preview img")
        .evaluate((img) => img.complete && img.naturalWidth > 0),
    ).toBeTruthy();
    page.once("dialog", (dlg) => dlg.accept("Modelo visual"));
    await page.getByRole("button", { name: "Salvar como modelo" }).click();
    await expect(page.getByRole("status")).toContainText("Modelo salvo");
    await page.getByRole("button", { name: "Design", exact: true }).click();
    await page.getByLabel("Rodapé").fill("Rodapé de teste");
    await page.getByRole("button", { name: "Salvar cópia privada" }).click();
    await expect(
      page.getByLabel("Comparar com revisão").locator("option"),
    ).toHaveCount(2);
    const archive = await (await f.request("/api/public/archive")).json();
    expect(archive.design.footer).toBe("Fel.dubas");
    expect(archive.posts).toEqual([]);
    await page.getByRole("button", { name: "Escritos", exact: true }).click();
    await page
      .getByLabel("Modelo", { exact: true })
      .selectOption({ label: "Modelo visual" });
    await page.getByRole("button", { name: "Criar escrito" }).click();
    await expect(
      page.getByRole("textbox", { name: "Galeria", exact: true }),
    ).toHaveText("Estudo da paisagem");
  } finally {
    await f.close();
  }
});
