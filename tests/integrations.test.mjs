import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./support.mjs";
import { calculate } from "../public/assets/components.js";
import { blank, clean } from "../server/model.mjs";
test("OAuth: contrato do callback, PKCE, conta permitida e sessão revogável", async (t) => {
  let account = 7,
    calls = 0;
  const remote = async (url, options) => {
    calls++;
    if (url.endsWith("/access_token")) {
      assert.match(JSON.parse(options.body).code_verifier, /^[0-9a-f]{64}$/);
      return Response.json({ access_token: "fixture" });
    }
    assert.equal(options.headers.Authorization, "Bearer fixture");
    return Response.json({ id: account });
  };
  const f = await fixture(
    0,
    {
      GITHUB_CLIENT_ID: "fixture",
      GITHUB_CLIENT_SECRET: "fixture",
      GITHUB_OWNER_ID: "17",
    },
    remote,
  );
  t.after(() => f.close());
  const start = await fetch(f.base + "/auth/github", { redirect: "manual" }),
    uri = new URL(start.headers.get("location")),
    cookie = start.headers
      .getSetCookie()
      .map((s) => s.split(";")[0])
      .join("; ");
  assert.equal(uri.searchParams.get("code_challenge_method"), "S256");
  const callback = (state) =>
    fetch(f.base + "/auth/callback?code=fixture&state=" + state, {
      headers: { Cookie: cookie },
      redirect: "manual",
    });
  assert.equal((await callback("invalido")).status, 403);
  assert.equal(calls, 0);
  assert.equal((await callback(uri.searchParams.get("state"))).status, 403);
  account = 17;
  const ok = await callback(uri.searchParams.get("state"));
  assert.equal(ok.status, 302);
  const session = ok.headers
    .getSetCookie()
    .find((c) => c.startsWith("atelier="))
    .split(";")[0];
  assert.equal(
    (await f.request("/api/private/workspace", "GET", null, session)).status,
    200,
  );
});
test("IA: autorização por envio e contrato sem acesso a rascunhos nem publicação", async (t) => {
  let requests = 0;
  const remote = async (url, options) => {
    requests++;
    assert.equal(url.origin, "https://provider.invalid");
    assert.deepEqual(JSON.parse(options.body), {
      model: "teste",
      messages: [{ role: "user", content: "Trecho escolhido" }],
    });
    return Response.json({ choices: [{ message: { content: "Proposta" } }] });
  };
  const f = await fixture(
    0,
    { AI_URL: "https://provider.invalid/chat", AI_MODEL: "teste" },
    remote,
  );
  t.after(() => f.close());
  const cookie = await f.sign(),
    path = "/api/private/ai";
  assert.equal(
    (await f.request(path, "POST", { text: "Trecho escolhido" }, cookie))
      .status,
    403,
  );
  assert.equal(requests, 0);
  assert.deepEqual(
    await (
      await f.request(
        path,
        "POST",
        { text: "Trecho escolhido", consent: true },
        cookie,
      )
    ).json(),
    { text: "Proposta" },
  );
  assert.equal(requests, 1);
  assert.equal(f.db.prepare("SELECT count(*) n FROM releases").get().n, 0);
});
test("registro versionado e simulação com propriedades validadas", () => {
  const d = blank();
  Object.assign(d.blocks[0], {
    type: "Simulação",
    params: { min: 0, max: 4, rate: 3, initial: -2 },
  });
  const b = clean(d).blocks[0];
  assert.equal(b.version, 1);
  assert.equal(calculate(b.params, 2), 4);
  d.blocks[0].version = 2;
  assert.throws(() => clean(d));
});
