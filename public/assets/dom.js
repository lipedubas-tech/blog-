import { simulationDefaults, calculate } from "./components.js";
import { inline } from "./inline.js";
import { experiment } from "./experiment.js";
export function el(tag, text, attrs = {}) {
  const n = document.createElement(tag);
  if (text !== null && text !== undefined) n.textContent = text;
  for (const [k, v] of Object.entries(attrs))
    if (v !== undefined) n.setAttribute(k, v);
  return n;
}
export function button(label, fn) {
  const b = el("button", label, { type: "button" });
  b.onclick = fn;
  return b;
}
export const titleOf = (d) =>
  d.title ||
  d.blocks.find((b) => b.type === "Texto" && b.text)?.text.slice(0, 75) ||
  "Fragmento sem título";
export function block(b, media) {
  const wrap = el("div", null, { id: "b-" + b.id });
  let n;
  switch (b.type) {
    case "Título":
      n = el("h3", b.text);
      break;
    case "Nota":
      n = el("details");
      n.append(el("summary", "Nota à margem"), inline(el("p"), b.text));
      break;
    case "Imagem":
    case "Galeria":
      n = el("figure");
      for (const id of b.media)
        n.append(
          el("img", null, { src: media(id), alt: b.text, loading: "lazy" }),
        );
      n.append(el("figcaption", b.text));
      break;
    case "Link":
      n = /^https?:\/\//i.test(b.href)
        ? el("a", b.text || b.href, {
            href: b.href,
            rel: "noopener noreferrer",
          })
        : el("span", b.text);
      break;
    case "Diagrama":
      n = el("figure");
      {
        const steps = b.text.split("\n").filter(Boolean);
        const diagram = el("ol", null, {
          class: "diagram",
          "aria-label": "Diagrama de sequência",
        });
        for (const line of steps) diagram.append(el("li", line));
        n.append(diagram);
      }
      break;
    case "Simulação": {
      const config = b.params || simulationDefaults;
      n = el("figure");
      const x = el("input", null, {
          type: "range",
          min: config.min,
          max: config.max,
          step: (config.max - config.min) / 100,
          value: config.min,
          "aria-label": "Variável x",
        }),
        output = el("output");
      const paint = () => {
        const v = Number(x.value);
        output.textContent =
          "x = " +
          v.toLocaleString("pt-BR") +
          " · y = " +
          calculate(config, v).toLocaleString("pt-BR");
      };
      x.oninput = paint;
      paint();
      n.append(
        el("figcaption", b.text || "Simulação linear"),
        el("p", "y = " + config.initial + " + (" + config.rate + " × x)"),
        x,
        output,
      );
      break;
    }
    case "Experimento":
      n = el("iframe", null, {
        sandbox: "",
        referrerpolicy: "no-referrer",
        title: "Componente experimental isolado",
      });
      n.srcdoc = experiment(b.text);
      break;
    default:
      n = inline(el("p"), b.text);
  }
  wrap.append(n);
  return wrap;
}
