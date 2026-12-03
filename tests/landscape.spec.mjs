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
    expect(requests).not.toContain("/assets/art/lua-mineral.webp");
    expect(requests).not.toContain("/assets/relevo.webp");
    for (const [selector, source] of [
      [".network-tigers", /\/art\/tigres-de-tinta(?:-256|-736)?\.webp$/],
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

test("a noite troca o sol pela lua e a lupa preserva os detalhes dos três tigres", async ({ page }, testInfo) => {
  const f = await fixture();
  try {
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await page.goto(f.base);
    const toggle = page.getByRole("button", { name: "Tema escuro" });
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#plate-image")).toHaveAttribute("alt", /lua/i);
    await expect(page.locator("#plate-title")).toHaveText("A lua e o viajante");
    const lens = page.getByRole("button", { name: "Ampliar a lua" });
    await lens.press("Enter");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toHaveAccessibleName("A lua e o viajante");
    await expect(dialog.locator("img")).toHaveAttribute("src", /lua-mineral\.webp$/);
    await expect(dialog.locator("output")).toHaveText("100%");
    await dialog.getByRole("button", { name: "Viajante" }).click();
    await expect(dialog.locator(".viewer-plate")).toHaveClass(/lunar-print/);
    await expect(dialog.locator("output")).toHaveText("320%");
    await page.keyboard.press("Escape");
    await expect(lens).toBeFocused();

    const tigers = page.locator(".network-tigers");
    const bounds = await tigers.boundingBox();
    const width = page.viewportSize().width;
    expect(bounds.width).toBeGreaterThan(width * (width <= 650 ? .8 : .34));
    expect(bounds.width / bounds.height).toBeCloseTo(736 / 947, 2);
    const tigerLens = page.getByRole("button", { name: "Ampliar os tigres" });
    if (testInfo.project.use.hasTouch) await tigerLens.tap();
    else await tigerLens.press("Enter");
    await expect(dialog).toHaveAccessibleName("Os três tigres");
    await expect(dialog.locator("img")).toHaveAttribute("src", /tigres-de-tinta-736\.webp$/);
    await expect.poll(() => dialog.locator("img").evaluate((img) => img.complete && img.clientWidth > 0 && img.naturalWidth)).toBe(736);
    await expect(dialog.getByRole("button", { name: "Lua" })).toBeHidden();
    const slider = dialog.getByRole("slider");
    await slider.press("ArrowRight");
    await expect(dialog.locator("output")).toHaveText("190%");
    await page.keyboard.press("Escape");
    await expect(tigerLens).toBeFocused();
    await toggle.click();
    await page.reload();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByRole("button", { name: "Ampliar o sol" })).toBeVisible();
  } finally {
    await f.close();
  }
});

test("a rede cheia continua navegável ao lado ou abaixo da gravura", async ({ page }) => {
  const f = await fixture();
  try {
    const posts = Array.from({ length: 60 }, (_, i) => ({
      id: "p" + i, title: "Escrito " + i, kind: "Ensaio", blocks: [], theme: "herdar",
      topic: i % 2 ? "Tempo" : "Leitura", links: i > 1 ? ["p0", "p" + (i - 1)] : [],
    }));
    const archive = await (await f.request("/api/public/archive")).json();
    await page.route("**/api/public/archive", (route) => route.fulfill({ json: { ...archive, posts } }));
    await page.goto(f.base + "/#rede");
    const map = page.locator("#mapa");
    await expect(map.locator("[data-node]")).toHaveCount(60);
    await expect(map.locator("line")).toHaveCount(116);
    await page.locator("#topic").selectOption("Tempo");
    await expect(map.locator("[data-node]")).toHaveCount(30);
    if (page.viewportSize().width <= 650) {
      await page.getByRole("link", { name: "Ir ao mapa" }).click();
      await expect(map).toBeFocused();
    }
    const nodes = map.locator("[data-node]");
    await nodes.last().focus();
    await page.keyboard.press("ArrowRight");
    await expect(nodes.first()).toBeFocused();
    await nodes.first().press("Enter");
    await expect(page.locator("#reader h2")).toHaveText("Escrito 1");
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
    await expect(page.locator("#solar-print")).not.toHaveClass(/lunar-print/);
    await expect(page.locator("#plate-title")).toHaveText("Capa do autor");
    await expect(page.locator("#plate-image")).toHaveAttribute("src", f.base + "/api/public/media/" + id);
  } finally {
    await f.close();
  }
});
