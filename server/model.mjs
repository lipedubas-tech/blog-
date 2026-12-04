import sanitizeHtml from "sanitize-html";
import { randomUUID } from "node:crypto";
export const kinds = [
  "Ensaio",
  "Fragmento",
  "Galeria",
  "Resenha",
  "Projeto",
  "Página",
];
import {
  types,
  registry,
  simulationDefaults,
} from "../public/assets/components.js";
export const defaults = {
  name: "Fel.dubas",
  intro: "Arquivo de ideias para daqui 50 anos algum robô ou parente meu achar.",
  footer: "Fel.dubas",
  theme: "ultramarino",
  texture: "papel",
  layout: "paisagem",
  font: "serif",
  width: "normal",
  cover: "",
  archiveLabel: "Arquivo",
  graphLabel: "Constelação",
  align: "esquerda",
  spacing: "normal",
  motion: "suave",
  order: ["inicio", "rede", "arquivo"],
};
export const uuid = (v) =>
  typeof v === "string" &&
  /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(v);
export function check(value, msg = "Dados inválidos", status = 400) {
  if (!value) throw Object.assign(new Error(msg), { status });
}
export function str(value, max) {
  check(typeof value === "string" && value.length <= max);
  return value.trim();
}
export function choice(value, set) {
  check(set.includes(value));
  return value;
}
export function theme(data) {
  const out = {};
  for (const key of ["name", "intro", "footer"])
    out[key] = str(data[key], key === "intro" ? 450 : 100);
  for (const [key, values] of Object.entries({
    theme: ["ultramarino", "oliva", "vinho"],
    texture: ["papel", "lisa"],
    layout: ["paisagem", "arquivo"],
    font: ["serif", "sans-serif"],
    width: ["normal", "larga"],
  }))
    out[key] = choice(data[key], values);
  for (const key of ["archiveLabel", "graphLabel"])
    out[key] = str(data[key] ?? defaults[key], 40) || defaults[key];
  out.cover = data.cover || "";
  check(!out.cover || uuid(out.cover));
  for (const [key, values] of Object.entries({
    align: ["esquerda", "centro"],
    spacing: ["normal", "compacto", "amplo"],
    motion: ["suave", "estática"],
  }))
    out[key] = choice(data[key] ?? defaults[key], values);
  out.order =
    data.order ||
    (out.layout === "arquivo" ? ["arquivo", "inicio", "rede"] : defaults.order);
  check(
    Array.isArray(out.order) &&
      out.order.length === 3 &&
      new Set(out.order).size === 3 &&
      out.order.every((k) => defaults.order.includes(k)),
  );
  return out;
}
export function clean(d) {
  check(
    d &&
      Array.isArray(d.blocks) &&
      d.blocks.length <= 150 &&
      Array.isArray(d.links) &&
      d.links.length <= 100 &&
      d.links.every(uuid),
  );
  check(/^\d{4}-\d\d-\d\d$/.test(d.date));
  const blocks = d.blocks.map((b) => {
    check(uuid(b.id));
    const type = choice(b.type, types),
      text = str(b.text || "", 24000);
    const media = b.media || [];
    check(Array.isArray(media) && media.length <= 20 && media.every(uuid));
    const href = str(b.href || "", 2000);
    if (href)
      check(
        /^https?:\/\//i.test(href) && URL.canParse(href),
        "Use uma URL HTTP ou HTTPS.",
      );
    check(
      (b.version ?? 1) === registry[type],
      "Versão de componente incompatível",
    );
    const out = { id: b.id, version: registry[type], type, text, href, media };
    if (type === "Simulação") {
      const params = { ...simulationDefaults, ...b.params };
      out.params = {};
      for (const k of Object.keys(simulationDefaults)) {
        check(
          Number.isFinite(params[k]) && Math.abs(params[k]) <= 1000000,
          "Parâmetro fora da faixa",
        );
        out.params[k] = params[k];
      }
      check(params.max > params.min, "O máximo deve superar o mínimo");
    }
    return out;
  });
  check(new Set(blocks.map((b) => b.id)).size === blocks.length);
  return {
    title: str(d.title, 220),
    kind: choice(d.kind, kinds),
    date: d.date,
    topic: str(d.topic, 100),
    state: choice(d.state, ["Concluído", "Em andamento", "Abandonado"]),
    comments: d.comments === true,
    theme: choice(d.theme || "herdar", [
      "herdar",
      "ultramarino",
      "oliva",
      "vinho",
    ]),
    links: [...new Set(d.links)],
    blocks,
  };
}
export function blank() {
  return {
    title: "",
    kind: "Fragmento",
    date: new Date().toISOString().slice(0, 10),
    topic: "",
    state: "Em andamento",
    comments: false,
    theme: "herdar",
    links: [],
    blocks: [
      { id: randomUUID(), type: "Texto", text: "", href: "", media: [] },
    ],
  };
}

export function released(d) {
  const tags =
    "article section div p span strong em h2 h3 h4 ol ul li details summary figure figcaption pre code blockquote br hr table tr th td tbody thead".split(
      " ",
    );
  return {
    ...d,
    blocks: d.blocks.map((b) => ({
      ...b,
      href: b.type === "Link" ? b.href : "",
      media: ["Imagem", "Galeria"].includes(b.type) ? b.media : [],
      text:
        b.type === "Experimento"
          ? sanitizeHtml(b.text, { allowedTags: tags, allowedAttributes: {} })
          : b.text,
    })),
  };
}
