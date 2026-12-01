import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { blank, released } from "../server/model.mjs";
test("o pacote de leitura contém exclusivamente recursos públicos identificados", () => {
  const files = readdirSync("public", {
    recursive: true,
    withFileTypes: true,
  }).filter((f) => f.isFile());
  for (const f of files) {
    assert.ok(f.parentPath.endsWith("assets"));
    assert.match(
      f.name,
      /^(landscapes|components|dom|reader|experiment|inline)\.js$|^style\.css$|^(horizonte|relevo)\.webp$/,
    );
  }
  const page = readFileSync("src/pages/index.astro", "utf8");
  assert.doesNotMatch(page, /server\/|DB_PATH|OWNER_EMAIL|private\/|studio\//);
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
