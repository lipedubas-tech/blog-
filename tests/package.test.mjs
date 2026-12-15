import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { blank, released } from "../server/model.mjs";
test("o pacote de leitura contém exclusivamente recursos públicos identificados", () => {
  const files = readdirSync("public", { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative("public/assets", join(entry.parentPath, entry.name)).split(sep).join("/"));
  assert.deepEqual(files.sort(), [
    "art/flanco-ocre.webp", "art/gravura-solar.webp", "art/lua-mineral.webp", "art/papel.webp", "art/tinta-ultramarina.webp",
    "art/tigres-de-tinta.webp", "art/tigres-de-tinta-736.webp",
    "art/tigres-de-tinta-256.webp", "art/tigres-em-ocre.webp", "art/tigres-em-ocre-240.webp",
    "art/tigres-em-ocre-500.webp", "art/travessia-celular.webp", "art/travessia-media.webp",
    "art/travessia-pequena.webp", "art/travessia.webp", "components.js",
    "constellation.js", "dom.js", "experiment.js", "horizonte.webp",
    "inline.js", "landscapes.js", "reader.js", "style.css", "opening.js", "art/retorno.webp",
    "art/retorno.mp4", "art/retorno.webm", "art/retorno-olho.webp",
  ].sort());
  const page = readFileSync("src/pages/index.astro", "utf8");
  assert.doesNotMatch(page, /server\/|DB_PATH|OWNER_EMAIL|private\/|studio\/|admin\//);
});
test("a projeção pública de componentes remove dados invisíveis e atributos do HTML importado", () => {
  const d = blank();
  d.blocks[0] = {
    ...d.blocks[0],
    type: "Experimento",
    text: '<!-- privado --><details data-note="privado"><summary>Abrir</summary><p>Olá</p></details>',
    href: "https://example.invalid",
    media: [d.blocks[0].id],
  };
  const b = released(d).blocks[0];
  assert.equal(b.text, "<details><summary>Abrir</summary><p>Olá</p></details>");
  assert.deepEqual(b.media, []);
  assert.equal(b.href, "");
});
