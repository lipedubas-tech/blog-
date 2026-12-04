import express from "express";
import { readFileSync } from "node:fs";
import sharp from "sharp";
import nodemailer from "nodemailer";
import {
  randomUUID,
  randomBytes,
  createHash,
  createHmac,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { fileURLToPath } from "node:url";
import { database, atomic } from "./db.mjs";
import {
  check,
  clean,
  str,
  theme,
  blank,
  uuid,
  choice,
  released,
} from "./model.mjs";

const root = fileURLToPath(new URL("../", import.meta.url)),
  token = () => randomBytes(32).toString("hex"),
  hash = (s) => createHash("sha256").update(s).digest("hex");
export function createApp(env = process.env, remoteFetch = fetch) {
  const app = express(),
    origin = new URL(env.ADMIN_ORIGIN || "http://localhost:4322").origin,
    publicOrigin = new URL(env.PUBLIC_ORIGIN || origin).origin;
  check(
    origin.startsWith("https://") ||
      ["localhost", "127.0.0.1", "[::1]"].includes(new URL(origin).hostname),
    "HTTPS obrigatório",
  );
  const db = database(env.DB_PATH || root + "private/archive.sqlite"),
    get = (q, ...v) => db.prepare(q).get(...v),
    all = (q, ...v) => db.prepare(q).all(...v),
    run = (q, ...v) => db.prepare(q).run(...v);
  const setting = (k) =>
    get("SELECT value FROM settings WHERE key=?", k)?.value;
  run("INSERT OR IGNORE INTO settings VALUES(?,?)", "rateSalt", token());
  // Atrás de um proxy que sobrescreve o cabeçalho (X-Real-IP no Railway), use o endereço que ele informa.
  const clientAddress = (req) =>
    (env.CLIENT_IP_HEADER && req.get(env.CLIENT_IP_HEADER)?.trim()) || req.ip || "";
  const fingerprint = (req) =>
    createHmac("sha256", setting("rateSalt"))
      .update(clientAddress(req))
      .digest("hex");
  const mail =
    env.SMTP_HOST && env.MAIL_FROM
      ? nodemailer.createTransport({
          host: env.SMTP_HOST,
          port: Number(env.SMTP_PORT || 465),
          secure: Number(env.SMTP_PORT || 465) === 465,
          requireTLS: true,
          ...(env.SMTP_CA_FILE
            ? { tls: { ca: readFileSync(env.SMTP_CA_FILE) } }
            : {}),
          auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
        })
      : null;
  const send = (to, subject, text) => {
    check(mail, "Envio de e-mail indisponível", 503);
    const day = new Date().toISOString().slice(0, 10),
      month = day.slice(0, 7);
    atomic(db, () => {
      run("DELETE FROM mail_counts WHERE day<?", month + "-01");
      const count = get("SELECT COALESCE(SUM(n),0) n FROM mail_counts").n;
      check(
        (get("SELECT n FROM mail_counts WHERE day=?", day)?.n || 0) <
          Number(env.SMTP_DAILY_LIMIT || 100) &&
          count < Number(env.SMTP_MONTHLY_LIMIT || 3000),
        "Limite de envio atingido",
        429,
      );
      run(
        "INSERT INTO mail_counts VALUES(?,1) ON CONFLICT(day) DO UPDATE SET n=n+1",
        day,
      );
    });
    return mail.sendMail({ from: env.MAIL_FROM, to, subject, text });
  };
  const cookie = {
    httpOnly: true,
    sameSite: "lax",
    secure: origin.startsWith("https:"),
    path: "/",
  };
  app.disable("x-powered-by");
  if (env.TRUST_LOOPBACK_PROXY === "true") app.set("trust proxy", "loopback");
  const prune = () => {
    run("DELETE FROM events WHERE day<date('now','-90 days')");
    run(
      "DELETE FROM readers WHERE confirmed=0 AND created<?",
      Date.now() - 86400000,
    );
    run("DELETE FROM limits WHERE expires<=?", Date.now());
  };
  prune();
  app.use((req, res, next) => {
    res.set({
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "X-Frame-Options": "DENY",
      "Content-Security-Policy":
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-src 'self' about:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
    });
    if (
      req.path.startsWith("/api/public/") &&
      req.headers.origin === publicOrigin
    ) {
      res.set({
        "Access-Control-Allow-Origin": publicOrigin,
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
      });
      res.vary("Origin");
      if (req.method === "OPTIONS") return res.sendStatus(204);
    }
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method))
      check(
        req.headers.origin === origin ||
          (req.path.startsWith("/api/public/") &&
            req.headers.origin === publicOrigin),
        "Origem recusada",
        403,
      );
    next();
  });
  app.use(express.json({ limit: "2mb" }));
  function rate(req, scope, max, seconds) {
    const key = scope + ":" + fingerprint(req),
      now = Date.now();
    run("DELETE FROM limits WHERE expires<=?", now);
    run(
      "INSERT INTO limits VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET n=n+1",
      key,
      now + seconds * 1000,
    );
    check(
      get("SELECT n FROM limits WHERE key=?", key).n <= max,
      "Muitas tentativas. Tente mais tarde.",
      429,
    );
  }
  const cookies = (req) =>
    Object.fromEntries(
      (req.headers.cookie || "").split(";").map((v) => v.trim().split("=")),
    );
  function session(res) {
    const key = token();
    run("DELETE FROM sessions WHERE expires<?", Date.now());
    run(
      "INSERT INTO sessions VALUES(?,?)",
      hash(key),
      Date.now() + 30 * 86400000,
    );
    res.cookie("atelier", key, { ...cookie, maxAge: 30 * 86400000 });
  }
  app.get("/api/auth/options", (_, res) =>
    res.json({
      github: !!(
        env.GITHUB_CLIENT_ID &&
        env.GITHUB_CLIENT_SECRET &&
        env.GITHUB_OWNER_ID
      ),
      password: !!(env.OWNER_EMAIL && env.OWNER_PASSWORD_HASH),
    }),
  );
  app.post("/api/auth/login", (req, res) => {
    rate(req, "login", 8, 900);
    const [salt, digest] = (env.OWNER_PASSWORD_HASH || "").split(".");
    check(
      env.OWNER_EMAIL && salt && /^[a-f0-9]{128}$/.test(digest || ""),
      "Acesso por senha não configurado",
      503,
    );
    const valid = timingSafeEqual(
      scryptSync(str(req.body.password, 512), salt, 64),
      Buffer.from(digest, "hex"),
    );
    check(
      valid && req.body.email === env.OWNER_EMAIL,
      "Credenciais inválidas",
      401,
    );
    session(res);
    res.sendStatus(204);
  });
  app.get("/auth/github", (req, res) => {
    check(
      env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET && env.GITHUB_OWNER_ID,
      "GitHub indisponível",
      503,
    );
    const state = token(),
      verifier = token();
    res.cookie("verifier", verifier, { ...cookie, maxAge: 600000 });
    res.cookie("oauth", state, { ...cookie, maxAge: 600000 });
    const params = new URLSearchParams({
      client_id: env.GITHUB_CLIENT_ID,
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
      code_challenge_method: "S256",
      redirect_uri: origin + "/auth/callback",
      state,
    });
    res.redirect("https://github.com/login/oauth/authorize?" + params);
  });
  app.get("/auth/callback", async (req, res) => {
    check(
      req.query.state &&
        req.query.state === cookies(req).oauth &&
        /^[0-9a-f]{64}$/.test(cookies(req).verifier || ""),
      "Autorização expirada",
      403,
    );
    res.clearCookie("oauth", cookie);
    res.clearCookie("verifier", cookie);
    const r = await remoteFetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        client_id: env.GITHUB_CLIENT_ID,
        client_secret: env.GITHUB_CLIENT_SECRET,
        code: req.query.code,
        code_verifier: cookies(req).verifier,
        redirect_uri: origin + "/auth/callback",
      }),
    });
    const { access_token } = await r.json();
    check(access_token, "Autorização recusada", 403);
    const account = await remoteFetch("https://api.github.com/user", {
      headers: {
        Authorization: "Bearer " + access_token,
        "User-Agent": "Fel-dubas",
      },
    });
    const user = await account.json();
    check(
      account.ok &&
        env.GITHUB_OWNER_ID &&
        String(user.id) === env.GITHUB_OWNER_ID,
      "Conta sem acesso",
      403,
    );
    session(res);
    res.redirect("/admin/");
  });
  app.use("/api/private", (req, res, next) => {
    check(
      get(
        "SELECT 1 FROM sessions WHERE token=? AND expires>?",
        hash(cookies(req).atelier || ""),
        Date.now(),
      ),
      "Entre no ateliê",
      401,
    );
    next();
  });
  app.post("/api/private/logout", (req, res) => {
    run("DELETE FROM sessions");
    res.clearCookie("atelier", cookie);
    res.sendStatus(204);
  });
  const docs = () =>
    all(
      "SELECT d.id,d.rev,d.data,r.rev published FROM docs d LEFT JOIN releases r ON r.id=d.id ORDER BY d.rowid DESC",
    ).map((x) => ({ ...x, data: JSON.parse(x.data) }));
  const design = () => {
    const row = get("SELECT * FROM designs ORDER BY rev DESC LIMIT 1");
    return { ...row, data: JSON.parse(row.data) };
  };
  app.get("/api/private/workspace", (_, res) =>
    res.json({
      docs: docs(),
      schedule: all("SELECT * FROM schedule"),
      shared: all("SELECT id,rev FROM public_history"),
      design: design(),
      designs: all("SELECT rev,data FROM designs ORDER BY rev DESC").map(
        (r) => ({ ...r, data: JSON.parse(r.data) }),
      ),
      templates: all("SELECT id,name FROM templates"),
      media: all("SELECT id FROM media"),
      comments: all("SELECT * FROM comments ORDER BY rowid DESC"),
      events: all("SELECT * FROM events ORDER BY day DESC LIMIT 120"),
      readers: get("SELECT count(*) n FROM readers WHERE confirmed=1").n,
      mail: !!mail,
      ai: !!env.AI_URL,
    }),
  );
  app.post("/api/private/docs", (req, res) => {
    const id = randomUUID(),
      t =
        req.body.template &&
        get("SELECT data FROM templates WHERE id=?", req.body.template);
    const d = t ? JSON.parse(t.data) : blank();
    if (t) d.blocks.forEach((b) => (b.id = randomUUID()));
    const data = JSON.stringify(d);
    atomic(db, () => {
      run("INSERT INTO docs VALUES(?,1,?)", id, data);
      run("INSERT INTO history(id,rev,data) VALUES(?,1,?)", id, data);
    });
    res.status(201).json({ id });
  });
  app.put("/api/private/docs/:id", (req, res) => {
    const id = req.params.id,
      data = JSON.stringify(clean(req.body.data)),
      rev = req.body.rev;
    atomic(db, () => {
      check(
        run(
          "UPDATE docs SET data=?,rev=rev+1 WHERE id=? AND rev=?",
          data,
          id,
          rev,
        ).changes,
        "Outra sessão alterou o texto. Reabra antes de salvar.",
        409,
      );
      run("INSERT INTO history(id,rev,data) VALUES(?,?,?)", id, rev + 1, data);
      run("DELETE FROM schedule WHERE id=?", id);
    });
    res.json({ rev: rev + 1 });
  });
  app.get("/api/private/docs/:id/history", (req, res) =>
    res.json(
      all(
        "SELECT rev,data,at FROM history WHERE id=? ORDER BY rev DESC",
        req.params.id,
      ).map((v) => ({ ...v, data: JSON.parse(v.data) })),
    ),
  );
  app.delete("/api/private/docs/:id/history/:rev", (req, res) => {
    const id = req.params.id,
      rev = Number(req.params.rev);
    check(Number.isSafeInteger(rev));
    check(
      !get("SELECT 1 FROM docs WHERE id=? AND rev=?", id, rev) &&
        !get("SELECT 1 FROM releases WHERE id=? AND rev=?", id, rev),
      "Substitua ou retire a revisão em uso antes de excluí-la",
      409,
    );
    atomic(db, () => {
      run("DELETE FROM public_history WHERE id=? AND rev=?", id, rev);
      check(
        run("DELETE FROM history WHERE id=? AND rev=?", id, rev).changes,
        "Revisão ausente",
        404,
      );
    });
    res.sendStatus(204);
  });
  app.delete("/api/private/templates/:id", (req, res) => {
    run("DELETE FROM templates WHERE id=?", req.params.id);
    res.sendStatus(204);
  });
  app.delete("/api/private/docs/:id", (req, res) => {
    run("DELETE FROM docs WHERE id=?", req.params.id);
    res.sendStatus(204);
  });
  function publish(id, rev) {
    const row = get("SELECT * FROM docs WHERE id=? AND rev=?", id, rev);
    check(row, "Revise e confirme a versão", 409);
    const d = JSON.parse(row.data);
    check(
      d.blocks.every(
        (b) =>
          !["Imagem", "Galeria"].includes(b.type) ||
          (b.media.length > 0 && b.text),
      ),
      "Imagens precisam de mídia e descrição",
    );
    check(
      d.blocks.some((b) => b.text || b.media.length),
      "Documento vazio",
    );
    check(d.kind === "Fragmento" || d.title, "Informe um título");
    for (const b of d.blocks)
      for (const id of b.media)
        check(get("SELECT 1 FROM media WHERE id=?", id), "Mídia ausente");
    run(
      "INSERT INTO releases VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data,rev=excluded.rev",
      row.id,
      JSON.stringify(released(d)),
      row.rev,
    );
    run("DELETE FROM schedule WHERE id=?", id);
  }
  app.post("/api/private/docs/:id/publish", (req, res) => {
    check(req.body.confirm === true, "Confirme a revisão", 409);
    atomic(db, () => publish(req.params.id, req.body.rev));
    res.sendStatus(204);
  });
  app.post("/api/private/docs/:id/schedule", (req, res) => {
    check(
      req.body.confirm === true &&
        Number.isSafeInteger(req.body.at) &&
        req.body.at > Date.now(),
      "Confirme uma data futura",
    );
    const row = get("SELECT rev FROM docs WHERE id=?", req.params.id);
    check(row?.rev === req.body.rev, "Revisão mudou", 409);
    run(
      "INSERT OR REPLACE INTO schedule VALUES(?,?,?)",
      req.params.id,
      row.rev,
      req.body.at,
    );
    res.sendStatus(204);
  });
  app.delete("/api/private/docs/:id/schedule", (req, res) => {
    run("DELETE FROM schedule WHERE id=?", req.params.id);
    res.sendStatus(204);
  });
  function tick(time = Date.now()) {
    prune();
    for (const job of all("SELECT * FROM schedule WHERE at<=?", time)) {
      try {
        atomic(db, () => publish(job.id, job.rev));
      } catch (e) {
        if (!e.status) throw e;
        run("DELETE FROM schedule WHERE id=?", job.id);
      }
    }
  }
  app.delete("/api/private/docs/:id/publish", (req, res) => {
    atomic(db, () => {
      run("DELETE FROM schedule WHERE id=?", req.params.id);
      run("DELETE FROM releases WHERE id=?", req.params.id);
    });
    res.sendStatus(204);
  });
  app.post("/api/private/templates", (req, res) => {
    run(
      "INSERT INTO templates VALUES(?,?,?)",
      randomUUID(),
      str(req.body.name, 100),
      JSON.stringify(clean(req.body.data)),
    );
    res.sendStatus(201);
  });
  app.post("/api/private/design", (req, res) => {
    check(req.body.rev === design().rev, "Tema alterado em outra sessão", 409);
    run(
      "INSERT INTO designs(data) VALUES(?)",
      JSON.stringify(theme(req.body.data)),
    );
    res.json(design());
  });
  app.post("/api/private/design/publish", (req, res) => {
    const d = design();
    check(
      req.body.confirm === true && req.body.rev === d.rev,
      "Confirme a revisão",
      409,
    );
    check(
      !d.data.cover || get("SELECT 1 FROM media WHERE id=?", d.data.cover),
      "Capa ausente",
    );
    run(
      "UPDATE settings SET value=? WHERE key='liveDesign'",
      JSON.stringify(d.data),
    );
    res.sendStatus(204);
  });
  app.post(
    "/api/private/media",
    express.raw({
      type: ["image/jpeg", "image/png", "image/webp"],
      limit: "8mb",
    }),
    async (req, res) => {
      check(Buffer.isBuffer(req.body), "Envie JPG, PNG ou WebP");
      const img = sharp(req.body, { limitInputPixels: 24000000 });
      const meta = await img.metadata();
      check(["jpeg", "png", "webp"].includes(meta.format), "Formato inválido");
      const bytes = await img
        .rotate()
        .resize({ width: 2000, withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer();
      const id = randomUUID();
      run("INSERT INTO media VALUES(?,?)", id, bytes);
      res.status(201).json({ id });
    },
  );
  const media = (id, res) => {
    const m = get("SELECT bytes FROM media WHERE id=?", id);
    check(m, "Mídia ausente", 404);
    res.type("webp").send(Buffer.from(m.bytes));
  };
  app.get("/api/private/media/:id", (req, res) => media(req.params.id, res));
  app.delete("/api/private/media/:id", (req, res) => {
    const id = req.params.id;
    check(uuid(id));
    check(
      JSON.parse(setting("liveDesign")).cover !== id &&
        !get("SELECT 1 FROM releases WHERE instr(data,?)>0", id),
      "Retire a publicação primeiro",
      409,
    );
    run("DELETE FROM media WHERE id=?", id);
    res.sendStatus(204);
  });
  const releases = () =>
    all("SELECT id,data FROM releases ORDER BY rowid DESC").map((r) => ({
      id: r.id,
      ...JSON.parse(r.data),
    }));
  app.get("/api/public/media/:id", (req, res) => {
    check(
      uuid(req.params.id) &&
        (JSON.parse(setting("liveDesign")).cover === req.params.id ||
          releases().some((d) =>
            d.blocks.some((b) => b.media.includes(req.params.id)),
          )),
      "Ausente",
      404,
    );
    media(req.params.id, res);
  });
  app.post("/api/private/docs/:id/history/:rev/share", (req, res) => {
    check(req.body.confirm === true);
    const r = get(
      "SELECT h.rev,h.data FROM history h JOIN releases p ON p.id=h.id WHERE h.id=? AND h.rev=?",
      req.params.id,
      req.params.rev,
    );
    check(r, "Publique o documento e escolha a revisão", 404);
    const d = released(JSON.parse(r.data));
    run(
      "INSERT OR REPLACE INTO public_history VALUES(?,?,?)",
      req.params.id,
      r.rev,
      JSON.stringify(d),
    );
    res.sendStatus(204);
  });
  app.delete("/api/private/docs/:id/history/:rev/share", (req, res) => {
    run(
      "DELETE FROM public_history WHERE id=? AND rev=?",
      req.params.id,
      req.params.rev,
    );
    res.sendStatus(204);
  });
  app.get("/api/public/history/:id", (req, res) => {
    const posts = releases(),
      live = posts.find((d) => d.id === req.params.id);
    check(live, "Ausente", 404);
    const ids = new Set(posts.map((p) => p.id)),
      images = new Set(posts.flatMap((p) => p.blocks.flatMap((b) => b.media)));
    res.json(
      all(
        "SELECT rev,data FROM public_history WHERE id=? ORDER BY rev DESC",
        req.params.id,
      ).map((r) => {
        const d = JSON.parse(r.data);
        return {
          rev: r.rev,
          data: {
            ...d,
            links: d.links.filter((id) => ids.has(id)),
            blocks: d.blocks.map((b) => ({
              ...b,
              media: b.media.filter((id) => images.has(id)),
            })),
          },
        };
      }),
    );
  });
  app.get("/api/public/archive", (_, res) => {
    const archive = releases(),
      ids = new Set(archive.map((d) => d.id));
    res.json({
      design: JSON.parse(setting("liveDesign")),
      posts: archive.map((d) => ({
        ...d,
        links: d.links.filter((id) => ids.has(id)),
      })),
      newsletter: !!mail,
      contact: !!(mail && env.CONTACT_TO),
    });
  });
  const active = (id) => {
    const row = get("SELECT data FROM releases WHERE id=?", id);
    check(row, "Publicação ausente", 404);
    return JSON.parse(row.data);
  };
  app.get("/api/public/comments/:id", (req, res) => {
    check(active(req.params.id).comments, "Comentários fechados", 404);
    res.json(
      all(
        "SELECT id,parent,anchor,body,kind FROM comments WHERE post=? ORDER BY rowid",
        req.params.id,
      ),
    );
  });
  app.post("/api/public/comments/:id", (req, res) => {
    rate(req, "comment", 5, 600);
    const post = active(req.params.id);
    check(post.comments, "Comentários fechados", 403);
    const { anchor, parent } = req.body,
      body = str(req.body.body, 2000);
    check(
      body.length >= 2 && (body.match(/https?:/g) || []).length <= 2,
      "Mensagem recusada",
    );
    check(!anchor || post.blocks.some((b) => b.id === anchor));
    check(
      !parent ||
        get(
          "SELECT id FROM comments WHERE id=? AND post=?",
          parent,
          req.params.id,
        ),
    );
    const key = fingerprint(req);
    check(
      !get("SELECT 1 FROM blocked WHERE key=?", key),
      "Envio bloqueado",
      403,
    );
    const id = randomUUID();
    atomic(db, () => {
      run(
        "INSERT INTO comments(id,post,parent,anchor,body,kind) VALUES(?,?,?,?,?,?)",
        id,
        req.params.id,
        parent || null,
        anchor || null,
        body,
        choice(req.body.kind, ["Comentário", "Bibliografia"]),
      );
      run("INSERT INTO authors VALUES(?,?)", id, key);
    });
    res.status(201).json({ id });
  });
  app.post("/api/public/report/:id", (req, res) => {
    rate(req, "report", 5, 600);
    run("UPDATE comments SET reported=1 WHERE id=?", req.params.id);
    res.sendStatus(204);
  });
  app.delete("/api/private/comments/:id", (req, res) => {
    if (req.query.block === "1")
      run(
        "INSERT OR IGNORE INTO blocked SELECT key FROM authors WHERE comment=?",
        req.params.id,
      );
    run("DELETE FROM comments WHERE id=?", req.params.id);
    res.sendStatus(204);
  });
  app.post("/api/public/event", (req, res) => {
    rate(req, "metrics", 120, 600);
    const { post, target = "", kind } = req.body;
    active(post);
    if (target) active(target);
    choice(kind, ["leitura-30s", "transição"]);
    check(kind === "transição" ? !!target : !target);
    run("DELETE FROM events WHERE day<date('now','-90 days')");
    run(
      "INSERT INTO events VALUES(date('now'),?,?,?,1) ON CONFLICT DO UPDATE SET n=n+1",
      post,
      target,
      kind,
    );
    res.sendStatus(204);
  });
  const email = (value) => {
    const v = str(value, 254).toLowerCase();
    check(/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(v), "E-mail inválido");
    return v;
  };
  app.post("/api/public/contact", async (req, res) => {
    rate(req, "contact", 3, 3600);
    check(env.CONTACT_TO, "Contato indisponível", 503);
    await send(
      env.CONTACT_TO,
      "Mensagem pelo arquivo",
      email(req.body.email) + "\n\n" + str(req.body.message, 3000),
    );
    res.sendStatus(204);
  });
  app.post("/api/public/subscribe", async (req, res) => {
    rate(req, "newsletter", 3, 3600);
    check(mail, "Newsletter indisponível", 503);
    const address = email(req.body.email);
    check(req.body.consent === true, "Consentimento necessário");
    const key = token();
    run(
      "DELETE FROM readers WHERE confirmed=0 AND created<?",
      Date.now() - 86400000,
    );
    if (!get("SELECT 1 FROM readers WHERE email=? AND confirmed=1", address)) {
      await send(
        address,
        "Confirme sua inscrição em Fel.dubas",
        "Para confirmar em até 24 horas, abra " +
          origin +
          "/newsletter/confirm/" +
          key +
          "\n\nExcluir inscrição: " +
          origin +
          "/newsletter/leave/" +
          key,
      );
      run(
        "INSERT INTO readers VALUES(?,0,?,?) ON CONFLICT(email) DO UPDATE SET token=excluded.token,created=excluded.created WHERE readers.confirmed=0",
        address,
        hash(key),
        Date.now(),
      );
    }
    res.sendStatus(204);
  });
  for (const mode of ["confirm", "leave"]) {
    const path = "/newsletter/" + mode + "/:key";
    app.get(path, (req, res) => {
      check(/^[a-f0-9]{64}$/.test(req.params.key));
      res
        .type("html")
        .send(
          '<html lang="pt-BR"><meta charset="utf-8"><title>Fel.dubas · Newsletter</title><form method="post"><button>' +
            (mode === "confirm"
              ? "Confirmar inscrição"
              : "Cancelar e excluir inscrição") +
            "</button></form></html>",
        );
    });
    app.post(path, (req, res) => {
      const key = hash(req.params.key);
      const reader = get("SELECT email FROM readers WHERE token=?", key);
      if (mode === "leave" && reader)
        run("DELETE FROM mail_jobs WHERE email=?", reader.email);
      const result =
        mode === "leave"
          ? run("DELETE FROM readers WHERE token=?", key)
          : run(
              "UPDATE readers SET confirmed=1 WHERE token=? AND created>?",
              key,
              Date.now() - 86400000,
            );
      check(result.changes, "Link expirado", 404);
      res.send(
        mode === "leave" ? "Inscrição excluída." : "Inscrição confirmada.",
      );
    });
  }
  app.post("/api/private/newsletter", async (req, res) => {
    check(req.body.confirm === true);
    const subject = str(req.body.subject, 180),
      body = str(req.body.text, 20000);
    let sent = 0;
    check(mail && subject && body, "Envio indisponível ou carta vazia", 400);
    const campaign = hash(subject + "\0" + body);
    for (const { email } of all(
      "SELECT email FROM readers WHERE confirmed=1",
    )) {
      const key = createHmac("sha256", setting("rateSalt"))
        .update("leave:" + email)
        .digest("hex");
      if (
        !run(
          "INSERT OR IGNORE INTO mail_jobs VALUES(?,?,'pending')",
          campaign,
          email,
        ).changes
      )
        continue;
      run("UPDATE readers SET token=? WHERE email=?", hash(key), email);
      try {
        await send(
          email,
          subject,
          body + "\n\nCancelar: " + origin + "/newsletter/leave/" + key,
        );
      } catch (e) {
        if (e.status === 429) {
          run(
            "DELETE FROM mail_jobs WHERE campaign=? AND email=?",
            campaign,
            email,
          );
          throw e;
        }
        throw Object.assign(
          new Error(
            "Entrega incerta. Confira o log do SMTP antes de repetir este destinatário.",
          ),
          { status: 502 },
        );
      }
      run(
        "UPDATE mail_jobs SET status='sent' WHERE campaign=? AND email=?",
        campaign,
        email,
      );
      sent++;
    }
    res.json({ sent });
  });
  app.post("/api/private/ai", async (req, res) => {
    check(
      env.AI_URL && req.body.consent === true,
      "Autorize o trecho selecionado",
      403,
    );
    const endpoint = new URL(env.AI_URL);
    check(endpoint.protocol === "https:");
    const response = await remoteFetch(endpoint, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(45000),
      headers: {
        "Content-Type": "application/json",
        ...(env.AI_KEY ? { Authorization: "Bearer " + env.AI_KEY } : {}),
      },
      body: JSON.stringify({
        model: env.AI_MODEL,
        messages: [{ role: "user", content: str(req.body.text, 18000) }],
      }),
    });
    check(response.ok, "Provedor indisponível", 502);
    res.json({
      text: (await response.json()).choices?.[0]?.message?.content || "",
    });
  });
  app.use("/admin", express.static(root + "studio"));
  // Endereço anterior do ateliê, mantido para favoritos já salvos.
  app.get(["/studio", "/studio/{*rest}"], (_, res) => res.redirect(301, "/admin/"));
  app.use("/shared", express.static(root + "public/assets"));
  app.use(express.static(root + "dist"));
  app.use((err, req, res, next) => {
    const code = Number(err.status) || 500;
    res.status(code).json({
      error: code === 500 ? "Falha interna" : String(err.message).slice(0, 180),
    });
  });
  return { app, db, tick };
}
