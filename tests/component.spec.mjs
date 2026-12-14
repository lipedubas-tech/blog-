import { test, expect } from "@playwright/test";
import { fixture } from "./support.mjs";
import { blank } from "../server/model.mjs";

test.use({ actionTimeout: 10000 });
test("percurso da rede, backlinks, fragmento sem título, isolamento do componente e teclado", async ({
  page,
}, testInfo) => {
  const f = await fixture(),
    cookie = await f.sign(),
    priv = (p, m, b) => f.request("/api/private/" + p, m, b, cookie);
  try {
    const make = async (text, links = [], extra = false) => {
      const id = (await (await priv("docs", "POST", {})).json()).id,
        d = blank();
      d.blocks[0].text = text;
      d.links = links;
      d.topic = extra ? "Filosofia" : "Leitura";
      if (extra)
        d.blocks.push({
          ...blank().blocks[0],
          type: "Experimento",
          text: "<details><summary>Explorar</summary><p>Uma hipótese</p></details>",
        });
      await priv("docs/" + id, "PUT", { rev: 1, data: d });
      await priv("docs/" + id + "/publish", "POST", { rev: 2, confirm: true });
      return id;
    };
    const first = await make("Um ponto de partida"),
      second = await make("Uma resposta", [first], true);
    await page.goto(f.base + "/#rede");
    await expect(page.locator("#network svg circle")).toHaveCount(2);
    await expect(page.locator("#network svg line")).toHaveCount(1);
    const nodes = page.locator("#network svg a");
    await nodes.first().focus();
    await page.keyboard.press("ArrowRight");
    await expect(nodes.nth(1)).toBeFocused();
    await expect(page.locator("#network line.connected")).toHaveCount(1);
    await page.locator("#topic").selectOption("Filosofia");
    await expect(page).toHaveURL(/assunto=Filosofia#rede$/);
    await page.reload();
    await expect(page.locator("#topic")).toHaveValue("Filosofia");
    await page
      .locator("#network ul")
      .getByRole("link", { name: "Uma resposta" })
      .click();
    await expect(page).toHaveURL(new RegExp(second + "$"));
    const frame = page.frameLocator("#reader iframe");
    await frame.getByText("Explorar").click();
    await expect(frame.getByText("Uma hipótese")).toBeVisible();
    await expect(page.locator("#reader iframe")).toHaveAttribute("sandbox", "");
    await page
      .locator("#reader > ul")
      .getByRole("link", { name: "Um ponto de partida" })
      .click();
    await expect(page).toHaveURL(new RegExp(first + "$"));
    await expect(
      page.getByRole("heading", { name: "Respostas a este texto" }),
    ).toBeVisible();
    await page
      .locator("#reader summary")
      .filter({ hasText: "Constelação deste texto" })
      .focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#reader svg.graph")).toBeVisible();
    const bookmark = page.locator(".reading-return");
    await expect(bookmark).toHaveAttribute("href", "#rede");
    await expect(bookmark.locator("img")).toHaveAttribute("src", /\/art\/tigres-em-ocre-240\.webp$/);
    await page.getByRole("button", { name: "Modo imersivo" }).click();
    await expect(page.locator("header")).toBeHidden();
    await expect(bookmark.locator("img")).toBeHidden();
    await page.getByRole("button", { name: "Modo imersivo" }).click();
    await bookmark.press("Enter");
    await expect(page.locator("#network-heading")).toBeFocused();
    const [map, tigers] = await Promise.all([
      page.locator("#network .star-chart").boundingBox(),
      page.locator(".network-tigers").boundingBox(),
    ]);
    expect(tigers.x + tigers.width <= map.x + 1 || tigers.y + tigers.height <= map.y + 1).toBe(true);
    const responseNode = page.locator("#network svg").getByRole("link", { name: "Uma resposta" });
    if (testInfo.project.use.hasTouch) await responseNode.tap();
    else await responseNode.press("Enter");
    await expect(page.locator("#reader h2")).toBeFocused();
    await expect(page.locator("#reader h2")).toHaveText("Uma resposta");
  } finally {
    await f.close();
  }
});
