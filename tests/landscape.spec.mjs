import { test, expect } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fixture } from "./support.mjs";

test("paisagens sem ampliação, atalhos ou filtros vazios", async ({ page }, testInfo) => {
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
    const { width: w, height: h } = page.viewportSize();
    expect(source).toMatch((w <= 650 && w <= h) || w / h <= .8
      ? /travessia-(pequena|celular)\.webp$/ : /travessia(-media)?\.webp$/);
    expect(requests).not.toContain("/assets/art/gravura-solar.webp");
    for (const file of ["retorno.mp4", "retorno.webm", "retorno-olho.webp"])
      expect(requests).not.toContain("/assets/art/" + file);
    expect(requests).not.toContain("/assets/art/lua-mineral.webp");
    expect(requests).not.toContain("/assets/relevo.webp");
    for (const [selector, source] of [
      [".network-tigers", /\/art\/tigres-de-tinta(?:-256|-736)?\.webp$/],
      [".library-tigers", /\/art\/tigres-em-ocre(?:-500)?\.webp$/],
    ]) {
      const illustration = page.locator(selector);
      await expect(illustration).toHaveAttribute("loading", "lazy");
      await illustration.scrollIntoViewIfNeeded();
      expect(await illustration.evaluate(async (image) => {
        await image.decode();
        return image.currentSrc;
      })).toMatch(source);
    }
    const width = page.viewportSize().width;
    const panel = await page.locator(".archive-front").boundingBox();
    const ochre = await page.locator(".library-tigers").boundingBox();
    expect(panel.x).toBe(0);
    expect(panel.width).toBe(width);
    expect(ochre.x + ochre.width).toBeCloseTo(width, 0);
    expect(ochre.width / ochre.height).toBeCloseTo(5 / 7, 3);
    if (width <= 650) {
      expect(ochre.width).toBe(width);
      expect(requests).not.toContain("/assets/art/flanco-ocre.webp");
    } else {
      expect(ochre.width).toBeGreaterThan(width * .37);
    }
    for (const selector of [".archive-jump", ".search", ".explore", "#filters", ".map-link"])
      await expect(page.locator(selector)).toBeHidden();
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

    await expect(page.locator("#inicio button, .tiger-print button, #atlas-viewer, [data-detail]")).toHaveCount(0);
    const scene = page.locator(".landscape");
    const position = { x: Math.floor(width * .77), y: 48 };
    if (testInfo.project.use.hasTouch) await scene.tap({ position });
    else await scene.click({ position });
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page).toHaveURL(f.base + "/");
    await expect(page.locator("#main")).not.toContainText("Relevo");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally {
    await f.close();
  }
});

test("a vinheta toca uma vez, aceita pular e só repete a pedido", async ({ page }, testInfo) => {
  const f = await fixture();
  try {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto(f.base);
    const film = page.locator("#opening");
    await expect(film).toBeVisible();
    // O filme toca em todas as larguras; nas composições verticais, deitado em tela cheia.
    await expect(film.locator("video")).toHaveCount(1);
    if (testInfo.project.name === "desktop") await expect(film).not.toHaveClass(/vertical/);
    else await expect(film).toHaveClass(/vertical/);
    await expect.poll(() => film.evaluate(el => Number(el.style.getPropertyValue("--elapsed")))).toBeGreaterThan(.01);
    await page.getByRole("button", { name: "Pular abertura" }).click();
    await expect(film).toBeHidden();
    await page.reload();
    await expect(page.locator("#network .chart-empty")).toBeVisible();
    await expect(film).toBeHidden();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(f.base + "/?abertura=1");
    await expect(film).toBeVisible();
    if (testInfo.project.name !== "desktop") await page.keyboard.press("Escape");
    await expect(film).toBeHidden({ timeout: 16000 });
    await expect(page.locator("#inicio h1")).toBeInViewport();
    await page.goto(f.base + "/?abertura=1#arquivo");
    await expect(film).toBeHidden();
  } finally {
    await f.close();
  }
});

test("o filme pousa no quadro da gravura e o título surge depois", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "O filme é das telas largas.");
  const f = await fixture();
  try {
    // Com menos movimento, o pouso não tem transição: o quadro do filme coincide de imediato.
    await page.goto(f.base + "/?abertura=1");
    const film = page.locator("#opening video");
    await expect(film).toHaveCount(1);
    await expect.poll(() => film.evaluate((v) => v.currentTime)).toBeGreaterThan(0);
    const gap = page.evaluate(() => new Promise((resolve) => {
      const box = document.querySelector("#opening");
      new MutationObserver((_, watch) => {
        if (!box.classList.contains("pousando")) return;
        watch.disconnect();
        requestAnimationFrame(() => {
          const video = box.querySelector("video"), plate = document.querySelector("#plate-image");
          const a = video.getBoundingClientRect(), b = plate.getBoundingClientRect();
          resolve({
            edges: Math.max(...["left", "top", "width", "height"].map((k) => Math.abs(a[k] - b[k]))),
            same: getComputedStyle(video).objectPosition === getComputedStyle(plate).objectPosition,
          });
        });
      }).observe(box, { attributes: true, attributeFilter: ["class"] });
    }));
    await film.evaluate((v) => { v.currentTime = v.duration - 1.2; });
    expect(await gap).toEqual({ edges: expect.any(Number), same: true });
    expect((await gap).edges).toBeLessThan(1);
    await expect(page.locator("#opening")).toBeHidden({ timeout: 5000 });
    await expect(page.locator("#inicio h1")).toBeInViewport();
    expect(await page.evaluate(() => scrollY)).toBe(0);
  } finally {
    await f.close();
  }
});

test("nas composições verticais, o filme cobre a tela deitado e se dissolve na capa", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "desktop", "O desktop usa a composição larga.");
  const f = await fixture();
  try {
    await page.goto(f.base + "/?abertura=1");
    const box = page.locator("#opening"), film = box.locator("video");
    await expect(box).toHaveClass(/vertical/);
    expect(await film.evaluate((v) => getComputedStyle(v).objectFit)).toBe("cover");
    expect(await film.evaluate((v) => getComputedStyle(v).rotate)).toBe("90deg");
    // Girado, o filme cobre a janela inteira, sem faixas.
    const cover = await film.evaluate((v) => {
      const r = v.getBoundingClientRect();
      return Math.max(Math.abs(r.left), Math.abs(r.top),
        Math.abs(r.right - innerWidth), Math.abs(r.bottom - innerHeight));
    });
    expect(cover).toBeLessThan(1);
    await expect.poll(() => film.evaluate((v) => v.currentTime)).toBeGreaterThan(0);
    await film.evaluate((v) => { v.currentTime = v.duration - 1.2; });
    await expect(box).toHaveClass(/dissolvendo/);
    await expect(box).toBeHidden({ timeout: 5000 });
    await expect(page.locator("#inicio h1")).toBeInViewport();
  } finally {
    await f.close();
  }
});

test("a rolagem aproxima o viajante, volta ao plano aberto e libera a rede", async ({ page }) => {
  const f = await fixture();
  try {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto(f.base);
    await expect(page.locator("#network .chart-empty")).toBeVisible();
    const camera = page.locator(".camera");
    const print = page.locator("#solar-print");
    const scale = () => print.evaluate((el) => Number(getComputedStyle(el).scale));
    const frame = await camera.boundingBox();
    const distance = (await page.locator(".landscape").boundingBox()).height - frame.height;
    expect(distance).toBeGreaterThan(0);
    await expect.poll(scale).toBe(1);
    await page.evaluate((y) => scrollTo(0, y), distance / 2);
    await expect.poll(scale).toBeGreaterThan(1.2);
    expect(await scale()).toBeLessThan(1.8);
    expect((await camera.boundingBox()).y).toBeCloseTo(frame.y, 0);
    await page.evaluate((y) => scrollTo(0, y), distance);
    await expect.poll(scale).toBeGreaterThan(1.75);
    await page.locator("nav [data-graph-label]").click();
    await expect(page.locator("#network-heading")).toBeInViewport();
    await page.locator(".wordmark").click();
    await expect.poll(scale).toBe(1);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(print).toHaveCSS("scale", "none");
    await expect(camera).toHaveCSS("position", "absolute");
    expect((await page.locator(".landscape").boundingBox()).height)
      .toBeCloseTo((await camera.boundingBox()).height, 0);
    await page.goto(f.base + "/?abertura=1");
    await expect(camera).toHaveCSS("position", "sticky");
    await page.evaluate((y) => scrollTo(0, y), distance);
    await expect.poll(scale).toBeGreaterThan(1.75);
    await page.goto(f.base);
    await expect(camera).toHaveCSS("position", "absolute");
  } finally {
    await f.close();
  }
});

test("a noite troca o sol pela lua e os tigres continuam sem ações", async ({ page }, testInfo) => {
  const f = await fixture();
  try {
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await page.goto(f.base);
    const toggle = page.getByRole("button", { name: "Tema escuro" });
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#plate-image")).toHaveAttribute("alt", /lua/i);
    await expect(page.locator(".moon-disc")).toHaveClass(/developed/);
    await expect(page.locator("#inicio button")).toHaveCount(0);
    const tigers = page.locator(".network-tigers");
    const bounds = await tigers.boundingBox();
    const width = page.viewportSize().width;
    expect(bounds.width).toBeGreaterThan(width * (width <= 650 ? .8 : .34));
    expect(bounds.width / bounds.height).toBeCloseTo(736 / 947, 2);
    if (testInfo.project.use.hasTouch) await tigers.tap();
    else await tigers.click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page).toHaveURL(f.base + "/");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator(".night-layer")).toHaveCSS("opacity", "0");
    await page.reload();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator("#plate-image")).toHaveAttribute("alt", /ouro/);
  } finally {
    await f.close();
  }
});

test("o crepúsculo avança e recua, inclusive com uma segunda troca durante a primeira", async ({ page }, testInfo) => {
  const f = await fixture();
  try {
    const archive = await (await f.request("/api/public/archive")).json();
    const posts = ["2026-01-01", "2026-01-02"].map((date, i) => ({
      id: "f" + i, title: "Lua " + i, date, kind: "Fragmento", topic: "Céu", links: [], blocks: [], theme: "herdar",
    }));
    await page.route("**/api/public/archive", (route) => route.fulfill({ json: { ...archive, posts } }));
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
    await page.goto(f.base);
    await page.keyboard.press("Escape");
    await expect(page.locator("body")).toHaveAttribute("data-motion", "suave");
    await expect(page.locator(".explore")).toHaveAttribute("href", "#texto/f1");
    await expect(page.locator("#filters")).toBeHidden();
    await expect(page.locator("#topic")).toBeHidden();
    await expect(page.locator(".chart-key")).toHaveCount(0);
    const night = page.locator(".night-layer");
    const toggle = page.getByRole("button", { name: "Tema escuro" });
    await expect(night).toHaveCSS("opacity", "0");
    await night.evaluate((layer) => {
      function sample(event) {
        if (event.target !== layer || event.propertyName !== "opacity") return;
        layer.removeEventListener("transitionrun", sample);
        const fade = layer.getAnimations().find((animation) => animation.transitionProperty === "opacity");
        fade.pause();
        fade.currentTime = fade.effect.getTiming().duration / 2;
      }
      layer.addEventListener("transitionrun", sample);
    });
    if (testInfo.project.use.hasTouch) await toggle.tap();
    else await toggle.press("Enter");
    await expect.poll(() => night.evaluate((layer) =>
      layer.getAnimations().some((animation) => animation.playState === "paused"))).toBe(true);
    const opacity = await night.evaluate((layer) => Number(getComputedStyle(layer).opacity));
    expect(opacity).toBeGreaterThan(0);
    expect(opacity).toBeLessThan(1);
    await expect(night.locator(".moon-disc")).toHaveClass(/developed/);
    await toggle.press("Enter");
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await expect(night).toHaveCSS("opacity", "0");
    await expect(toggle).toBeFocused();

    await page.locator(".archive-jump").press("Enter");
    const search = page.getByRole("searchbox");
    await search.fill("lua");
    await toggle.evaluate((button) => button.focus({ preventScroll: true }));
    const scroll = await page.evaluate(() => scrollY);
    await page.keyboard.press("Enter");
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await page.evaluate(() => document.activeViewTransition?.finished);
    await expect(search).toHaveValue("lua");
    expect(await page.evaluate(() => scrollY)).toBeCloseTo(scroll, 0);
    await page.reload();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(await night.evaluate((layer) => layer.getAnimations().length)).toBe(0);
  } finally {
    await f.close();
  }
});

test("o crepúsculo anima mesmo com menos movimento pedido e antes de o serviço responder", async ({ page }, testInfo) => {
  const f = await fixture();
  try {
    let release;
    const held = new Promise((resolve) => (release = resolve));
    await page.route("**/api/public/**", async (route) => {
      await held;
      await route.continue();
    });
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    await page.goto(f.base);
    const toggle = page.getByRole("button", { name: "Tema escuro" });
    if (testInfo.project.use.hasTouch) await toggle.tap();
    else await toggle.click();
    await expect(page.locator("body")).toHaveClass(/theme-blend/);
    const night = page.locator(".night-layer");
    expect(await night.evaluate((layer) => layer.getAnimations().length)).toBeGreaterThan(0);
    release();
    await expect(night).toHaveCSS("opacity", "1");
    // Terminada a passagem, a classe sai e a regra de menos movimento volta a valer para o resto da página.
    await expect(page.locator("body")).not.toHaveClass(/theme-blend/, { timeout: 6000 });
  } finally {
    await page.unrouteAll({ behavior: "ignoreErrors" });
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
    const painting = page.locator(".library-tigers");
    const originalHeight = (await painting.boundingBox()).height;
    await expect(page.locator("#posts .entry")).toHaveCount(60);
    await page.locator(".archive-jump").press("Enter");
    await page.getByRole("searchbox").fill("Escrito 59");
    await expect(page.locator("#posts .entry")).toHaveCount(1);
    expect((await painting.boundingBox()).height).toBe(originalHeight);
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
    await expect(page.locator("nav [data-graph-label]")).toHaveText("Rede de leituras");
    await expect(page.locator("#plate-image")).toHaveAttribute("src", f.base + "/api/public/media/" + id);
    await page.locator(".landscape").hover();
    await expect(page.locator("#solar-print")).toHaveCSS("transform", "none");
    await expect(page.locator("#inicio button, #atlas-viewer")).toHaveCount(0);
    await page.getByRole("button", { name: "Tema escuro" }).click();
    expect(await page.locator(".night-layer").evaluate((layer) => layer.getAnimations().length)).toBe(0);
    await page.reload();
    await expect(page.getByRole("button", { name: "Tema escuro" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#solar-print")).not.toHaveClass(/lunar-print/);
    await expect(page.locator("#plate-image")).toHaveAttribute("alt", /autor/);
    await expect(page.locator("#plate-image")).toHaveAttribute("src", f.base + "/api/public/media/" + id);
  } finally {
    await f.close();
  }
});
