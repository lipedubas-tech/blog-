import { test, expect } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fixture } from "./support.mjs";

test("edição solar, lupa por teclado e toque, retorno de foco e movimento reduzido", async ({ page }, testInfo) => {
  const f = await fixture();
  try {
    const requests = [];
    page.on("request", (r) => requests.push(new URL(r.url()).pathname));
    await page.goto(f.base);
    await expect(page.locator("#network .chart-empty")).toBeVisible();
    expect(await page.locator("#main > section").evaluateAll((nodes) =>
      nodes.slice(0, 3).map((n) => n.id))).toEqual(["inicio", "rede", "arquivo"]);
    const source = await page.locator("#plate-image").evaluate(async (img) => {
      await img.decode();
      return img.currentSrc;
    });
    expect(source).toMatch(page.viewportSize().width <= 650
      ? /travessia-(pequena|celular)\.webp$/ : /travessia(-media)?\.webp$/);
    expect(requests).not.toContain("/assets/art/gravura-solar.webp");
    expect(requests).not.toContain("/assets/relevo.webp");
    for (const [selector, source] of [
      [".network-tigers", /\/art\/tigres-de-tinta(?:-256)?\.webp$/],
      [".library-tigers", /\/art\/tigres-em-ocre(?:-240)?\.webp$/],
    ]) {
      const illustration = page.locator(selector);
      await expect(illustration).toHaveAttribute("loading", "lazy");
      await illustration.scrollIntoViewIfNeeded();
      expect(await illustration.evaluate(async (image) => {
        await image.decode();
        return image.currentSrc;
      })).toMatch(source);
    }
    await page.evaluate(() => scrollTo(0, 0));
    if (process.env.VISUAL_OUTPUT) {
      mkdirSync(process.env.VISUAL_OUTPUT, { recursive: true });
      await page.screenshot({
        path: join(process.env.VISUAL_OUTPUT, testInfo.project.name + ".png"),
        fullPage: true,
      });
    }
    await page.locator(".landscape").hover();
    await expect(page.locator("#solar-print")).toHaveCSS("transform", "none");

    const lens = page.getByRole("button", { name: "Ampliar o sol" });
    await lens.focus();
    await page.keyboard.press("Enter");
    const viewer = page.getByRole("dialog", { name: "O sol e o viajante" });
    await expect(viewer).toBeVisible();
    await expect(viewer.locator('button[data-detail="sol"]')).toHaveAttribute("aria-pressed", "true");
    const traveler = viewer.getByRole("button", { name: "Viajante" });
    if (testInfo.project.use.hasTouch) await traveler.tap();
    else await traveler.click();
    await expect(viewer.locator("output")).toHaveText("320%");
    await expect.poll(() => viewer.locator(".viewport").evaluate((e) => e.scrollTop)).toBeGreaterThan(0);
    const slider = viewer.getByRole("slider");
    await slider.focus();
    await page.keyboard.press("ArrowRight");
    await expect(viewer.locator("output")).toHaveText("330%");
    await page.keyboard.press("Escape");
    await expect(viewer).toBeHidden();
    await expect(lens).toBeFocused();
    await expect(page.locator("#main")).not.toContainText("Relevo");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally {
    await f.close();
  }
});

test("capa do autor, ordem publicada, tema e preferência estática", async ({ page }) => {
  const f = await fixture();
  try {
    const cookie = await f.sign();
    const image = await f.request("/api/private/media", "POST",
      readFileSync("public/assets/horizonte.webp"), cookie, { "Content-Type": "image/webp" });
    expect(image.status).toBe(201);
    const { id } = await image.json();
    const { design } = await (await f.request("/api/public/archive")).json();
    const saved = await f.request("/api/private/design", "POST", { rev: 1, data: {
      ...design, cover: id, order: ["arquivo", "inicio", "rede"], motion: "estática", graphLabel: "Rede de leituras",
    } }, cookie);
    const { rev } = await saved.json();
    expect((await f.request("/api/private/design/publish", "POST", { rev, confirm: true }, cookie)).status).toBe(204);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto(f.base);
    await expect(page.locator("#main > section").first()).toHaveId("arquivo");
    await expect(page.locator(".explore")).toHaveAccessibleName("Explorar a Rede de leituras");
    await expect(page.locator("#plate-image")).toHaveAttribute("src", f.base + "/api/public/media/" + id);
    await page.locator(".landscape").hover();
    await expect(page.locator("#solar-print")).toHaveCSS("transform", "none");
    await page.getByRole("button", { name: "Capa", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Capa do autor" }).locator("img")).toHaveAttribute("src", f.base + "/api/public/media/" + id);
    await page.getByRole("button", { name: "Fechar" }).click();
    await page.getByRole("button", { name: "Tema escuro" }).click();
    await page.reload();
    await expect(page.getByRole("button", { name: "Tema escuro" })).toHaveAttribute("aria-pressed", "true");
  } finally {
    await f.close();
  }
});
