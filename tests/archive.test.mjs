import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import sharp from "sharp";
import { fixture } from "./support.mjs";
import { blank, clean } from "../server/model.mjs";
import { backupDay } from "../scripts/maintenance.mjs";
import { transfer } from "../scripts/backup.mjs";
const setup = async (t) => {
  const f = await fixture();
  t.after(() => f.close());
  return f;
};
test("autorização, origem, expiração e revogação", async (t) => {
  const f = await setup(t),
    p = "/api/private/workspace",
    cookie = await f.sign();
  assert.equal((await f.request(p)).status, 401);
  assert.equal((await f.request(p, "GET", null, cookie)).status, 200);
  assert.equal(
    (
      await f.request("/api/private/docs", "POST", {}, cookie, {
        Origin: "https://invalid.example",
      })
    ).status,
    403,
  );
  await f.request("/api/private/logout", "POST", {}, cookie);
  assert.equal((await f.request(p, "GET", null, cookie)).status, 401);
  const other = await f.sign();
  f.db.exec("UPDATE sessions SET expires=0");
  assert.equal((await f.request(p, "GET", null, other)).status, 401);
});
test("o ateliê abre em /admin e o endereço antigo leva até ele", async (t) => {
  const f = await setup(t),
    admin = await f.request("/admin/");
  assert.equal(admin.status, 200);
  assert.match(await admin.text(), /Entrar no ateliê[\s\S]*src="\/admin\/studio\.js"/);
  assert.equal((await f.request("/admin/studio.js")).status, 200);
  for (const old of ["/studio", "/studio/", "/studio/studio.js"]) {
    const r = await fetch(f.base + old, { redirect: "manual" });
    assert.equal(r.status, 301, old);
    assert.equal(r.headers.get("location"), "/admin/");
  }
});
test("o limite de tentativas usa o cabeçalho do proxy somente quando configurado", async (t) => {
  const attempt = (f, address) =>
    f.request("/api/auth/login", "POST", { email: "x@example.invalid", password: "errada" }, "", { "X-Real-IP": address });
  const direct = await setup(t);
  for (let i = 0; i < 8; i++) assert.equal((await attempt(direct, "198.51.100." + i)).status, 401);
  assert.equal((await attempt(direct, "198.51.100.99")).status, 429);
  const proxied = await fixture(0, { CLIENT_IP_HEADER: "x-real-ip" });
  t.after(() => proxied.close());
  for (let i = 0; i < 8; i++) assert.equal((await attempt(proxied, "203.0.113.7")).status, 401);
  assert.equal((await attempt(proxied, "203.0.113.7")).status, 429);
  assert.equal((await attempt(proxied, "203.0.113.8")).status, 401);
});
test("publicação explícita, concorrência, histórico e isolamento do grafo e mídia", async (t) => {
  const f = await setup(t),
    cookie = await f.sign(),
    priv = (path, m, b) => f.request("/api/private/" + path, m, b, cookie),
    pub = async () => (await f.request("/api/public/archive")).json();
  const create = async () => (await (await priv("docs", "POST", {})).json()).id,
    id = await create(),
    other = await create();
  const image = await sharp({
    create: { width: 3, height: 2, channels: 3, background: "navy" },
  })
    .jpeg()
    .withMetadata()
    .toBuffer();
  const upload = await f.request("/api/private/media", "POST", image, cookie, {
      "Content-Type": "image/jpeg",
    }),
    mid = (await upload.json()).id;
  const media = () => f.request("/api/public/media/" + mid);
  assert.equal((await media()).status, 404);
  const d = blank();
  d.links = [other];
  d.blocks[0].text = "Fixture de integração";
  d.blocks.push({
    ...blank().blocks[0],
    type: "Imagem",
    text: "Amostra azul",
    media: [mid],
  });
  const edits = await Promise.all([
    priv("docs/" + id, "PUT", { rev: 1, data: d }),
    priv("docs/" + id, "PUT", { rev: 1, data: d }),
  ]);
  assert.deepEqual(edits.map((r) => r.status).sort(), [200, 409]);
  assert.equal((await pub()).posts.length, 0);
  assert.equal(
    (await priv("docs/" + id + "/publish", "POST", { rev: 2 })).status,
    409,
  );
  assert.equal(
    (await priv("docs/" + id + "/publish", "POST", { rev: 2, confirm: true }))
      .status,
    204,
  );
  assert.deepEqual((await pub()).posts[0].links, []);
  assert.equal((await media()).status, 200);
  const m = await sharp(
    Buffer.from(await (await media()).arrayBuffer()),
  ).metadata();
  assert.equal(m.format, "webp");
  assert.equal(m.exif, undefined);
  const fresh = structuredClone(d);
  fresh.blocks[0].text = "rascunho secreto";
  await priv("docs/" + id, "PUT", { rev: 2, data: fresh });
  assert.ok(!JSON.stringify(await pub()).includes("rascunho secreto"));
  const h = await (await priv("docs/" + id + "/history")).json();
  assert.equal(h.length, 3);
  assert.equal(
    (await priv("docs/" + id, "PUT", { rev: 3, data: h[1].data })).status,
    200,
  );
  await priv("docs/" + id + "/publish", "DELETE");
  assert.equal((await media()).status, 404);
  assert.equal((await pub()).posts.length, 0);
});
test("moderação, thread, anotação e métricas agregadas", async (t) => {
  const f = await setup(t),
    cookie = await f.sign(),
    priv = (p, m, b) => f.request("/api/private/" + p, m, b, cookie);
  const id = (await (await priv("docs", "POST", {})).json()).id,
    d = blank();
  d.blocks[0].text = "Parágrafo";
  d.comments = true;
  await priv("docs/" + id, "PUT", { rev: 1, data: d });
  await priv("docs/" + id + "/publish", "POST", { rev: 2, confirm: true });
  const path = "/api/public/comments/" + id,
    post = (body, parent) =>
      f.request(path, "POST", {
        body,
        parent,
        anchor: d.blocks[0].id,
        kind: "Comentário",
      });
  const a = await (await post("Nota de teste")).json(),
    b = await (await post("Resposta", a.id)).json();
  assert.ok(b.id);
  await f.request("/api/public/report/" + a.id, "POST", {});
  assert.equal(
    f.db.prepare("SELECT reported FROM comments WHERE id=?").get(a.id).reported,
    1,
  );
  assert.equal(
    (
      await f.request("/api/public/event", "POST", {
        kind: "leitura-30s",
        post: id,
      })
    ).status,
    204,
  );
  assert.equal(f.db.prepare("SELECT n FROM events").get().n, 1);
  await priv("comments/" + a.id + "?block=1", "DELETE");
  assert.equal((await (await f.request(path)).json()).length, 0);
  assert.equal((await post("Outro")).status, 403);
});
test("validação de blocos, links, spam e serviços opcionais", async (t) => {
  const f = await setup(t),
    d = blank();
  d.blocks[0].href = "file:///private";
  assert.throws(() => clean(d));
  for (let i = 0; i < 8; i++)
    assert.equal(
      (
        await f.request("/api/auth/login", "POST", {
          email: f.email,
          password: "errado",
        })
      ).status,
      401,
    );
  assert.equal(
    (
      await f.request("/api/auth/login", "POST", {
        email: f.email,
        password: "errado",
      })
    ).status,
    429,
  );
  assert.equal(
    (
      await f.request("/api/public/subscribe", "POST", {
        consent: true,
        email: "a@example.invalid",
      })
    ).status,
    503,
  );
  assert.equal((await f.request("/api/private/ai", "POST", {})).status, 401);
});
test("backup diário criptografado, repetição, restauração em banco separado e integridade", async (t) => {
  const f = await setup(t),
    key = randomBytes(32).toString("hex"),
    cookie = await f.sign();
  await f.request("/api/private/docs", "POST", {}, cookie);
  const folder = join(f.dir, "backups"),
    config = { DB_PATH: f.dbPath, BACKUP_DIR: folder, BACKUP_KEY_HEX: key };
  await backupDay(config);
  await backupDay(config);
  assert.equal(readdirSync(folder).length, 1);
  const source = join(folder, readdirSync(folder)[0]),
    dest = join(f.dir, "separate.sqlite");
  assert.ok(!readFileSync(source).includes(Buffer.from("SQLite format")));
  await assert.rejects(transfer("restore", source, dest, "f".repeat(64)));
  assert.ok(!existsSync(dest));
  await transfer("restore", source, dest, key);
  const restored = new DatabaseSync(dest);
  assert.equal(restored.prepare("SELECT count(*) n FROM docs").get().n, 1);
  assert.equal(restored.prepare("SELECT count(*) n FROM sessions").get().n, 0);
  restored.close();
  await assert.rejects(transfer("restore", source, dest, key));
});
test("a retenção de backups segue BACKUP_DAYS", async (t) => {
  const f = await setup(t),
    folder = join(f.dir, "retencao"),
    config = { DB_PATH: f.dbPath, BACKUP_DIR: folder, BACKUP_KEY_HEX: randomBytes(32).toString("hex"), BACKUP_DAYS: "2" };
  for (let day = 1; day <= 5; day++) await backupDay(config, new Date(Date.UTC(2026, 11, day, 12)));
  assert.deepEqual(readdirSync(folder).sort(), [
    "archive-2026-12-03.felbackup", "archive-2026-12-04.felbackup", "archive-2026-12-05.felbackup",
  ]);
});
test("agendamento exige revisão exata, edição cancela e o relógio publica somente a revisão confirmada", async (t) => {
  const f = await setup(t),
    cookie = await f.sign(),
    priv = (p, m, b) => f.request("/api/private/" + p, m, b, cookie),
    at = Date.now() + 60000;
  const id = (await (await priv("docs", "POST", {})).json()).id,
    d = blank();
  d.blocks[0].text = "Teste futuro";
  await priv("docs/" + id, "PUT", { rev: 1, data: d });
  assert.equal(
    (
      await priv("docs/" + id + "/schedule", "POST", {
        rev: 2,
        at,
        confirm: true,
      })
    ).status,
    204,
  );
  await priv("docs/" + id, "PUT", { rev: 2, data: d });
  f.tick(at + 1);
  assert.equal(f.db.prepare("SELECT count(*) n FROM releases").get().n, 0);
  await priv("docs/" + id + "/schedule", "POST", { rev: 3, at, confirm: true });
  f.tick(at + 1);
  assert.equal(f.db.prepare("SELECT rev FROM releases").get().rev, 3);
  assert.equal(
    (await (await f.request("/api/public/history/" + id)).json()).length,
    0,
  );
  await priv("docs/" + id + "/history/2/share", "POST", { confirm: true });
  assert.equal(
    (await (await f.request("/api/public/history/" + id)).json())[0].rev,
    2,
  );
  await priv("docs/" + id + "/publish", "DELETE");
  assert.equal((await f.request("/api/public/history/" + id)).status, 404);
});
