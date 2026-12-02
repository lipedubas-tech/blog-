import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { scryptSync, randomBytes } from "node:crypto";
import { createApp } from "../server/app.mjs";
export async function fixture(port = 0, options = {}, remoteFetch) {
  const dir = mkdtempSync(join(tmpdir(), "fel-test-")),
    password = randomBytes(24).toString("hex"),
    email = "owner@example.invalid",
    salt = "test-only";
  const origin = "http://127.0.0.1:" + (port || 4322),
    dbPath = join(dir, "private.sqlite");
  const { app, db, tick } = createApp(
    {
      ADMIN_ORIGIN: origin,
      DB_PATH: dbPath,
      OWNER_EMAIL: email,
      OWNER_PASSWORD_HASH:
        salt + "." + scryptSync(password, salt, 64).toString("hex"),
      ...options,
    },
    remoteFetch,
  );
  const server = await new Promise((resolve) => {
    const s = app.listen(port, "127.0.0.1", () => resolve(s));
  });
  const base = "http://127.0.0.1:" + server.address().port;
  const request = (path, method = "GET", body, cookie = "", headers = {}) =>
    fetch(base + path, {
      method,
      headers: {
        Origin: origin,
        ...(body ? { "Content-Type": "application/json" } : {}),
        Cookie: cookie,
        ...headers,
      },
      ...(body
        ? { body: Buffer.isBuffer(body) ? body : JSON.stringify(body) }
        : {}),
    });
  const sign = async () => {
    const r = await request("/api/auth/login", "POST", { email, password });
    return r.headers.get("set-cookie").split(";")[0];
  };
  return {
    tick,
    dir,
    email,
    password,
    origin,
    base,
    dbPath,
    db,
    request,
    sign,
    close: async () => {
      const closed = new Promise((resolve) => server.close(resolve));
      // Chromium can preconnect without sending an HTTP request.
      server.closeAllConnections();
      await closed;
      db.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
