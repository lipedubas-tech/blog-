import { el, button, block, titleOf } from "./dom.js";
const $ = (s) => document.querySelector(s),
  origin = document.documentElement.dataset.api || location.origin;
const api = async (path, payload) => {
  const r = await fetch(origin + "/api/public/" + path, {
    credentials: "omit",
    cache: "no-store",
    ...(payload
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      : {}),
  });
  if (!r.ok) throw Error((await r.json()).error || "Serviço indisponível");
  return r.status === 204 ? null : r.json();
};
let posts = [],
  filter = "Todos",
  previous = null,
  current = null,
  epoch = 0,
  activeSeconds = 0,
  last = performance.now();
const msg = (t) => ($("#service").textContent = t);
const link = (d) => el("a", titleOf(d), { href: "#texto/" + d.id });
const prefs = (key, value) => {
  try {
    if (value === undefined) return localStorage.getItem(key);
    localStorage.setItem(key, value);
  } catch {}
};
document.body.classList.toggle("dark", prefs("dark") === "true");
$("#appearance").onclick = () =>
  prefs("dark", document.body.classList.toggle("dark"));
function sky() {
  const h = $(".hero");
  h.style.setProperty("--sky", 30 + Math.random() * 40 + "%");
  h.style.setProperty("--zoom", (1.02 + Math.random() * 0.06).toFixed(2));
}
sky();
$("#sky").onclick = sky;
$(".hero").onpointermove = (e) => {
  if (
    e.pointerType === "mouse" &&
    !matchMedia("(prefers-reduced-motion:reduce)").matches
  )
    $(".hero").style.setProperty(
      "--sky",
      38 + (24 * e.clientX) / innerWidth + "%",
    );
};
function library() {
  const group = $("#filters");
  group.replaceChildren();
  for (const kind of ["Todos", ...new Set(posts.map((d) => d.kind))]) {
    const b = button(kind, () => {
      filter = kind;
      library();
    });
    b.setAttribute("aria-pressed", String(filter === kind));
    group.append(b);
  }
  const normalize = (s) =>
    s.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/\p{M}/gu, "");
  const q = normalize($("#query").value),
    list = $("#posts");
  list.replaceChildren();
  for (const d of posts.filter(
    (d) =>
      (filter === "Todos" || d.kind === filter) &&
      normalize(titleOf(d) + " " + d.topic).includes(q),
  )) {
    const a = link(d);
    a.className = "entry";
    a.replaceChildren(
      el("span", [d.kind, d.topic, d.date].filter(Boolean).join(" · "), {
        class: "meta",
      }),
      el("strong", titleOf(d)),
    );
    list.append(a);
  }
  if (!list.children.length)
    list.append(
      el(
        "p",
        posts.length
          ? "Nenhum texto corresponde à busca."
          : "Nenhuma publicação disponível.",
        { class: "empty" },
      ),
    );
}
function graph(local, container) {
  const items =
      local ||
      posts.filter(
        (d) =>
          !$("#topic").value ||
          $("#topic").value === "Todos" ||
          d.topic === $("#topic").value,
      ),
    area = container || $("#network");
  area.replaceChildren();
  if (!items.length) {
    area.append(
      el(
        "p",
        "As conexões aparecem quando há publicações sobre este assunto.",
        { class: "empty" },
      ),
    );
    return;
  }
  const ns = "http://www.w3.org/2000/svg",
    svg = (tag, attrs) => {
      const n = document.createElementNS(ns, tag);
      for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
      return n;
    };
  const chart = svg("svg", {
      class: "graph",
      viewBox: "0 0 700 340",
      "aria-label": "Mapa de relações",
      role: "img",
    }),
    coords = new Map(),
    list = el("ul");
  items.forEach((d, i) => {
    const angle = (2 * Math.PI * i) / items.length;
    coords.set(d.id, [
      350 + 230 * Math.cos(angle),
      170 + 115 * Math.sin(angle),
    ]);
  });
  for (const d of items) {
    const [x, y] = coords.get(d.id);
    for (const id of d.links.filter((id) => coords.has(id))) {
      const [u, v] = coords.get(id);
      chart.append(svg("line", { x1: x, y1: y, x2: u, y2: v }));
    }
  }
  for (const d of items) {
    const [x, y] = coords.get(d.id),
      a = svg("a", { href: "#texto/" + d.id, "aria-label": titleOf(d) }),
      t = svg("text", { x, y: y + 21, "text-anchor": "middle" });
    t.textContent = titleOf(d).slice(0, 22);
    a.append(svg("circle", { cx: x, cy: y, r: 7 }), t);
    chart.append(a);
    const li = el("li");
    li.append(link(d));
    const targets = items.filter((p) => d.links.includes(p.id));
    if (targets.length) {
      li.append(" responde a ");
      targets.forEach((p, i) => {
        if (i) li.append(", ");
        li.append(link(p));
      });
    }
    list.append(li);
  }
  area.append(chart, list);
}
function makeForm(parent, name, inputs, submit) {
  const form = el("form", null, { class: "stack" });
  for (const [key, label, type = "text"] of inputs) {
    const l = el("label", label),
      i = type === "textarea" ? el("textarea") : el("input", null, { type });
    i.name = key;
    i.required = true;
    l.append(i);
    form.append(l);
  }
  const b = el("button", name),
    status = el("span", "", { role: "status" });
  form.append(b, status);
  form.onsubmit = async (e) => {
    e.preventDefault();
    b.disabled = true;
    try {
      status.textContent =
        (await submit(Object.fromEntries(new FormData(form)))) || "Enviado.";
      form.reset();
    } catch (e) {
      status.textContent = e.message;
    } finally {
      b.disabled = false;
    }
  };
  parent.append(form);
  return form;
}
async function discussion(d, area, version) {
  const rows = await api("comments/" + d.id);
  if (version !== epoch) return;
  area.replaceChildren(el("h3", "À margem do texto"));
  let parent = null,
    anchor = null;
  const target = el("span", "Comentário geral", { class: "meta" }),
    select = (p, a) => {
      parent = p;
      anchor = a;
      target.textContent = p
        ? "Respondendo ao comentário"
        : a
          ? "Anotando o parágrafo selecionado"
          : "Comentário geral";
      target.scrollIntoView({ block: "center" });
    };
  const nodes = new Map();
  for (const row of rows) {
    const item = el("div", null, {
      class: "thread" + (row.parent ? " reply" : ""),
    });
    item.append(
      el("small", row.kind + (row.anchor ? " · anotação" : "")),
      el("p", row.body),
      button("Responder", () => select(row.id, row.anchor)),
      button("Denunciar", async (e) => {
        try {
          await api("report/" + row.id, {});
          e.target.textContent = "Denunciado";
          e.target.disabled = true;
        } catch (err) {
          msg(err.message);
        }
      }),
    );
    (nodes.get(row.parent) || area).append(item);
    nodes.set(row.id, item);
  }
  area.append(
    target,
    button("Limpar seleção", () => select(null, null)),
  );
  const form = makeForm(
    area,
    "Enviar comentário",
    [["body", "Mensagem", "textarea"]],
    async (v) => {
      await api("comments/" + d.id, { ...v, anchor, parent });
      await discussion(d, area, version);
      return "Publicado.";
    },
  );
  const kind = el("select", null, {
    name: "kind",
    "aria-label": "Tipo de contribuição",
  });
  for (const k of ["Comentário", "Bibliografia"]) kind.append(el("option", k));
  form.prepend(kind);
  for (const b of d.blocks) {
    const element = document.getElementById("b-" + b.id);
    element?.querySelector(".annotate")?.remove();
    if (element && b.type === "Texto") {
      const action = button("Anotar parágrafo", () => select(null, b.id));
      action.className = "annotate";
      element.append(action);
    }
  }
}
function route() {
  const version = ++epoch,
    hash = location.hash,
    reader = $("#reader"),
    reading = hash.startsWith("#texto/");
  reader.hidden = !reading;
  for (const sel of ["#inicio", "#arquivo", "#rede"]) $(sel).hidden = reading;
  document.body.classList.remove("immersive");
  document.body.dataset.theme =
    document.body.dataset.siteTheme || "ultramarino";
  current = null;
  activeSeconds = 0;
  last = performance.now();
  if (hash === "#privacidade" && !$("#privacy").open) $("#privacy").showModal();
  if (!reading) {
    document.title = "Fel.dubas · Arquivo de pensamentos";
    if (hash && ["#inicio", "#rede", "#arquivo"].includes(hash))
      $(hash).scrollIntoView();
    return;
  }
  const d = posts.find((d) => d.id === hash.slice(7));
  reader.replaceChildren();
  if (!d) {
    reader.append(
      el("h2", "Publicação indisponível"),
      el("a", "Voltar ao arquivo", { href: "#arquivo" }),
    );
    return;
  }
  current = d.id;
  if (previous && previous !== d.id)
    api("event", { kind: "transição", post: previous, target: d.id }).catch(
      () => {},
    );
  previous = d.id;
  document.title = titleOf(d) + " · Fel.dubas";
  if (d.theme !== "herdar") document.body.dataset.theme = d.theme;
  const tools = el("div", null, { class: "tools" });
  let size = Number(prefs("reading") || 1.15);
  const resize = (delta) => {
    size = Math.min(2, Math.max(1, size + delta));
    reader.style.setProperty("--reading", size + "rem");
    prefs("reading", size);
  };
  resize(0);
  tools.append(
    button("A−", () => resize(-0.1)),
    button("A+", () => resize(0.1)),
    button("Modo imersivo", () => document.body.classList.toggle("immersive")),
    el("a", "Arquivo", { href: "#arquivo" }),
  );
  reader.append(
    el("span", [d.kind, d.topic, d.date, d.state].filter(Boolean).join(" · "), {
      class: "meta",
    }),
    el("h2", titleOf(d)),
    tools,
  );
  for (const b of d.blocks)
    reader.append(block(b, (id) => origin + "/api/public/media/" + id));
  for (const [label, items] of [
    ["Este texto responde a", posts.filter((p) => d.links.includes(p.id))],
    ["Respostas a este texto", posts.filter((p) => p.links.includes(d.id))],
  ])
    if (items.length) {
      const list = el("ul");
      for (const item of items) {
        const li = el("li");
        li.append(link(item));
        list.append(li);
      }
      reader.append(el("h3", label), list);
    }
  const nearby = posts.filter(
    (p) => p.id === d.id || d.links.includes(p.id) || p.links.includes(d.id),
  );
  if (nearby.length > 1) {
    const local = el("details"),
      canvas = el("div");
    local.append(el("summary", "Constelação deste texto"), canvas);
    reader.append(local);
    graph(nearby, canvas);
  }
  const history = el("details"),
    content = el("div");
  history.append(el("summary", "Histórico compartilhado"), content);
  history.ontoggle = async () => {
    if (!history.open) return;
    try {
      const rows = await api("history/" + d.id);
      content.replaceChildren();
      if (!rows.length)
        content.append(el("p", "O autor ainda não compartilhou revisões."));
      for (const r of rows) {
        const entry = el("details");
        entry.append(
          el("summary", "Revisão " + r.rev + " · " + titleOf(r.data)),
        );
        for (const b of r.data.blocks) {
          const rendered = block(b, (id) => origin + "/api/public/media/" + id);
          rendered.removeAttribute("id");
          entry.append(rendered);
        }
        content.append(entry);
      }
    } catch (e) {
      content.textContent = e.message;
    }
  };
  reader.append(history);
  if (d.comments) {
    const area = el("section");
    reader.append(area);
    discussion(d, area, version).catch((e) => msg(e.message));
  }
  reader.scrollIntoView();
}
setInterval(() => {
  const now = performance.now(),
    elapsed = Math.min(1.5, (now - last) / 1000);
  last = now;
  if (current && !document.hidden && document.hasFocus()) {
    activeSeconds += elapsed;
    if (activeSeconds >= 30) {
      activeSeconds = 0;
      api("event", { kind: "leitura-30s", post: current }).catch(() => {});
    }
  }
}, 1000);
$("#query").oninput = library;
$("#topic").onchange = () => graph();
window.addEventListener("hashchange", route);
$("#privacy").onclose = () => {
  if (location.hash === "#privacidade")
    history.replaceState(null, "", "#inicio");
};
try {
  const data = await api("archive");
  posts = data.posts;
  const d = data.design;
  for (const n of document.querySelectorAll("[data-name]"))
    n.textContent = d.name;
  $("#intro").textContent = d.intro;
  $("#foot").textContent = d.footer;
  document.body.dataset.siteTheme = d.theme;
  document.body.dataset.texture = d.texture;
  document.body.dataset.width = d.width;
  document.body.style.fontFamily = d.font;
  document.body.dataset.align = d.align || "esquerda";
  document.body.dataset.spacing = d.spacing || "normal";
  document.body.dataset.motion = d.motion || "suave";
  if (d.cover) {
    $(".hero img").src = origin + "/api/public/media/" + d.cover;
    $(".hero img").alt = "Capa escolhida pelo autor";
  }
  $('nav a[href="#arquivo"]').textContent = d.archiveLabel || "Arquivo";
  $('nav a[href="#rede"]').textContent = d.graphLabel || "Constelação";
  const order =
    d.order ||
    (d.layout === "arquivo"
      ? ["arquivo", "inicio", "rede"]
      : ["inicio", "arquivo", "rede"]);
  for (const key of [...order].reverse())
    $("#main").prepend(document.getElementById(key));
  for (const t of new Set(posts.map((d) => d.topic).filter(Boolean)))
    $("#topic").append(el("option", t));
  const forms = $("#forms");
  $("#correspondencia").hidden = !data.contact && !data.newsletter;
  if (data.newsletter)
    makeForm(
      forms,
      "Receber confirmação",
      [
        ["email", "E-mail para a newsletter", "email"],
        ["consent", "Aceito receber a newsletter", "checkbox"],
      ],
      async (v) => {
        await api("subscribe", { ...v, consent: v.consent === "on" });
        return "Confira sua caixa de entrada.";
      },
    );
  if (data.contact)
    makeForm(
      forms,
      "Enviar ao autor",
      [
        ["email", "Seu e-mail", "email"],
        ["message", "Mensagem privada", "textarea"],
      ],
      (v) => api("contact", v),
    );
} catch {
  msg("O serviço do acervo está indisponível.");
}
library();
graph();
route();
