import { constellation } from "./constellation.js?v=leitura2";
import { landscapes } from "./landscapes.js?v=leitura2";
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
  unavailable = false,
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
const scenes = landscapes();
// O link da prévia vale só nesta página. Não muda as preferências do leitor.
const preview = new URLSearchParams(location.search).get("abertura") === "1";
const motion = matchMedia("(prefers-reduced-motion: no-preference)");
function frameOpening() {
  $("#inicio").toggleAttribute("data-journey", preview || motion.matches);
}
frameOpening();
motion.addEventListener("change", frameOpening);
const systemTheme = matchMedia("(prefers-color-scheme: dark)");
let darkTheme, blendEnd;
// A passagem dura até 3,4 s. Depois dela, a classe sai para que a regra de menos movimento
// volte a valer para o resto da página.
function appearance(dark, animate = false) {
  clearTimeout(blendEnd);
  document.body.classList.toggle("theme-blend", animate);
  if (animate) blendEnd = setTimeout(() => document.body.classList.remove("theme-blend"), 4500);
  document.body.classList.toggle("dark", dark);
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
  scenes.setNight(dark);
  $("#appearance").setAttribute("aria-pressed", String(dark));
  $("meta[name=theme-color]").content = dark ? "#172437" : "#f5efdf";
}
function followSystemTheme() {
  const saved = prefs("dark");
  darkTheme = saved == null ? systemTheme.matches : saved === "true";
  appearance(darkTheme);
}
followSystemTheme();
systemTheme.addEventListener("change", followSystemTheme);
$("#appearance").onclick = () => {
  darkTheme = !darkTheme;
  prefs("dark", darkTheme);
  const horizon = $("#solar-print").getBoundingClientRect();
  const skyInView = horizon.bottom > $("header").offsetHeight && horizon.top < innerHeight;
  // Por decisão do autor, a troca de tema anima mesmo com o pedido de menos movimento do aparelho.
  // Só a composição estática do ateliê aplica a nova luz de imediato.
  const animate = document.body.dataset.motion === "suave";
  if (animate && !skyInView && document.startViewTransition) {
    document.startViewTransition(() => appearance(darkTheme));
  } else {
    appearance(darkTheme, animate);
  }
};
function library() {
  const group = $("#filters");
  group.replaceChildren();
  const kinds = new Set(posts.map((d) => d.kind));
  group.hidden = kinds.size < 2;
  for (const kind of group.hidden ? [] : ["Todos", ...kinds]) {
    const b = button(kind, () => {
      filter = kind;
      library();
      Array.from(group.children).find((child) => child.textContent === kind)?.focus();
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
        unavailable ? "Não foi possível carregar os escritos." : posts.length
          ? "Nenhum texto corresponde à busca."
          : "Nenhuma publicação disponível.",
        { class: "empty" },
      ),
    );
}
function graph(local, container = $("#network")) {
  const topic = $("#topic").value;
  const items = local || posts.filter((d) => !topic || d.topic === topic);
  constellation(items, container, link, unavailable);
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
    wasReading = !reader.hidden,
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
    if (["#inicio", "#rede", "#arquivo"].includes(hash)) {
      const section = $(hash);
      if (wasReading) section.querySelector("h1, h2").focus({ preventScroll: true });
      section.scrollIntoView();
    }
    return;
  }
  const d = posts.find((d) => d.id === hash.slice(7));
  const heading = el("h2", d ? titleOf(d) : "Publicação indisponível", { tabindex: "-1" });
  reader.replaceChildren();
  if (!d) {
    reader.append(
      heading,
      el("a", "Voltar ao arquivo", { href: "#arquivo" }),
    );
    heading.focus();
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
    heading,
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
  const signature = $("#reader-signature").content.cloneNode(true);
  reader.append(signature);
  if (d.comments) {
    const area = el("section");
    reader.append(area);
    discussion(d, area, version).catch((e) => msg(e.message));
  }
  heading.focus({ preventScroll: true });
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
$("#topic").onchange = () => {
  const url = new URL(location.href);
  const topic = $("#topic").value;
  if (topic) url.searchParams.set("assunto", topic);
  else url.searchParams.delete("assunto");
  history.replaceState(history.state, "", url);
  graph();
};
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
  document.body.dataset.font = d.font;
  document.body.dataset.align = d.align || "esquerda";
  document.body.dataset.spacing = d.spacing || "normal";
  document.body.dataset.motion = d.motion || "suave";
  if (d.cover) {
    scenes.cover(origin + "/api/public/media/" + d.cover);
  }
  for (const label of document.querySelectorAll("[data-archive-label]"))
    label.textContent = d.archiveLabel || "Arquivo";
  for (const label of document.querySelectorAll("[data-graph-label]"))
    label.textContent = d.graphLabel || "Constelação";
  const order =
    d.order ||
    (d.layout === "arquivo"
      ? ["arquivo", "inicio", "rede"]
      : ["inicio", "rede", "arquivo"]);
  const sections = order.map((key) => document.getElementById(key));
  if (sections.some((section, i) => $("#main").children[i] !== section))
    $("#main").prepend(...sections);
  for (const t of new Set(posts.map((d) => d.topic).filter(Boolean)))
    $("#topic").append(el("option", t));
  const topics = new Set(posts.map((post) => post.topic || ""));
  $("#topic").closest("label").hidden = topics.size < 2;
  if (posts.length) {
    const latest = posts.reduce((a, b) => (b.date || "") > (a.date || "") ? b : a);
    $(".explore").href = "#texto/" + latest.id;
    $(".explore").hidden = false;
    $(".search").hidden = false;
    $(".archive-jump").hidden = false;
    $(".map-intro").hidden = false;
    if (!posts.some((post) => post.links.length))
      $(".map-intro").textContent = "Cada estrela abre um escrito.";
  }
  $(".map-link").hidden = !posts.length;
  $("#topic").value = new URL(location.href).searchParams.get("assunto") || "";
  if (topics.size < 2 || $("#topic").selectedIndex < 0) $("#topic").value = "";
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
  unavailable = true;
  msg("O serviço do acervo está indisponível.");
}
library();
graph();
route();
