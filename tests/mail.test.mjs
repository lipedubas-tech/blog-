import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { SMTPServer } from "smtp-server";
import { fixture } from "./support.mjs";
test("SMTP local com TLS: contato, confirmação, newsletter, repetição e exclusão", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "fel-mail-")),
    key = join(dir, "key"),
    cert = join(dir, "cert"),
    messages = [];
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  execFileSync(
    "openssl",
    [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-keyout",
      key,
      "-out",
      cert,
      "-days",
      "1",
      "-subj",
      "/CN=localhost",
      "-addext",
      "subjectAltName=IP:127.0.0.1,DNS:localhost",
    ],
    { stdio: "ignore" },
  );
  const smtp = new SMTPServer({
    key: readFileSync(key),
    cert: readFileSync(cert),
    onAuth(auth, session, done) {
      done(null, { user: auth.username });
    },
    onData(stream, session, done) {
      let data = "";
      stream.on("data", (chunk) => (data += chunk));
      stream.on("end", () => {
        messages.push(data.replace(/=\r?\n/g, ""));
        done();
      });
    },
  });
  await new Promise((r) => smtp.listen(0, "127.0.0.1", r));
  t.after(() => new Promise((r) => smtp.close(r)));
  const f = await fixture(0, {
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: smtp.server.address().port,
    SMTP_USER: "fixture",
    SMTP_PASS: "fixture",
    SMTP_CA_FILE: cert,
    MAIL_FROM: "editor@example.invalid",
    CONTACT_TO: "receiver@example.invalid",
  });
  t.after(() => f.close());
  const sub = (consent) =>
    f.request("/api/public/subscribe", "POST", {
      email: "reader@example.invalid",
      consent,
    });
  assert.equal((await sub(false)).status, 400);
  assert.equal((await sub(true)).status, 204);
  assert.equal(messages.length, 1);
  const confirm = messages[0].match(/\/newsletter\/confirm\/[0-9a-f]{64}/)[0];
  assert.equal((await f.request(confirm)).status, 200);
  assert.equal(
    f.db.prepare("SELECT confirmed FROM readers").get().confirmed,
    0,
  );
  assert.equal((await f.request(confirm, "POST", {})).status, 200);
  const cookie = await f.sign(),
    letter = () =>
      f.request(
        "/api/private/newsletter",
        "POST",
        { confirm: true, subject: "Carta", text: "Texto de teste" },
        cookie,
      );
  assert.equal((await (await letter()).json()).sent, 1);
  assert.equal((await (await letter()).json()).sent, 0);
  const leave = messages[1].match(/\/newsletter\/leave\/[0-9a-f]{64}/)[0];
  assert.equal((await f.request(leave, "POST", {})).status, 200);
  assert.equal(f.db.prepare("SELECT count(*) n FROM readers").get().n, 0);
  assert.equal(f.db.prepare("SELECT count(*) n FROM mail_jobs").get().n, 0);
  assert.equal(
    (
      await f.request("/api/public/contact", "POST", {
        email: "reader@example.invalid",
        message: "Contato de teste",
      })
    ).status,
    204,
  );
  assert.equal(messages.length, 3);
});
