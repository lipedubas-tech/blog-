import { el, titleOf } from "./dom.js";

function svg(tag, attributes) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  return node;
}

export function constellation(items, area, link, unavailable = false) {
  area.replaceChildren();
  area.setAttribute("aria-busy", "false");
  const figure = el("figure", null, { class: "star-chart" });
  if (area.id === "network") {
    figure.id = "mapa";
    figure.tabIndex = -1;
  }
  area.append(figure);
  if (!items.length) {
    figure.append(el("p", unavailable
      ? "O mapa está indisponível no momento."
      : "A Constelação aguarda o primeiro escrito.", { class: "chart-empty" }));
    return;
  }

  const columns = Math.min(items.length, 3);
  const height = 75 + 105 * Math.ceil(items.length / columns);
  const chart = svg("svg", { class: "graph", height, role: "group", "aria-label": "Mapa de relações entre escritos" });
  const field = el("div", null, { class: "chart-field" });
  const legend = el("figcaption", null, { class: "chart-key" });
  legend.append(el("span", "Escrito"), el("span", "Resposta"));
  field.append(chart);
  figure.append(field, legend);

  const points = new Map(items.map((post, index) => {
    const row = Math.floor(index / columns);
    const column = row % 2 ? columns - 1 - index % columns : index % columns;
    const x = columns === 1 ? 50 : columns === 2 ? [25, 75][column] : [19, 50, 81][column];
    const y = 52 + 105 * row + (columns === 1 ? 20 : [31, 0, 14][column]);
    return [post.id, { post, x: x + "%", y, neighbors: new Set(), targets: [] }];
  }));
  const edges = [];
  for (const [id, point] of points) {
    for (const targetId of new Set(point.post.links)) {
      const target = points.get(targetId);
      if (!target) continue;
      const line = svg("line", { x1: point.x, y1: point.y, x2: target.x, y2: target.y });
      chart.append(line);
      edges.push({ from: id, to: targetId, line });
      point.neighbors.add(targetId);
      target.neighbors.add(id);
      point.targets.push(target.post);
    }
  }

  if (!edges.length) legend.remove();
  const list = el("ul"), anchors = [];
  for (const [id, point] of points) {
    const { post, x, y } = point, name = titleOf(post);
    const anchor = svg("a", { href: "#texto/" + id, "aria-label": name, "data-node": id });
    const label = svg("text", { x, y: y + 30, "text-anchor": "middle" });
    const title = svg("title", {});
    title.textContent = name;
    label.textContent = name.length > 13 ? name.slice(0, 12).trimEnd() + "…" : name;
    anchor.append(title, svg("circle", { cx: x, cy: y, r: 6.5 }), label);
    anchors.push(anchor);
    chart.append(anchor);

    const li = el("li");
    li.append(link(post));
    if (point.targets.length) {
      li.append(" responde a ");
      point.targets.forEach((target, i) => {
        if (i) li.append(", ");
        li.append(link(target));
      });
    }
    list.append(li);
  }
  function highlight(id) {
    for (const { from, to, line } of edges)
      line.classList.toggle("connected", from === id || to === id);
    for (const anchor of anchors)
      anchor.classList.toggle("neighbor", !!points.get(id)?.neighbors.has(anchor.dataset.node));
  }
  chart.addEventListener("focusin", (e) => highlight(e.target.closest("a")?.dataset.node));
  chart.addEventListener("focusout", () => highlight(null));
  chart.addEventListener("pointerover", (e) => highlight(e.target.closest("a")?.dataset.node));
  chart.addEventListener("pointerleave", () => highlight(document.activeElement?.dataset.node));
  chart.addEventListener("keydown", (e) => {
    const index = anchors.indexOf(e.target.closest("a"));
    if (index < 0 || !["ArrowLeft", "ArrowRight"].includes(e.key)) return;
    e.preventDefault();
    const step = e.key === "ArrowRight" ? 1 : -1;
    anchors[(index + step + anchors.length) % anchors.length].focus();
  });

  const relations = el("details", null, { class: "relation-list", open: "" });
  relations.append(el("summary", edges.length ? "Relações em lista" : "Títulos completos"), list);
  area.append(relations);
}
