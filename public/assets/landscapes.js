export function landscapes() {
  const scene = document.querySelector(".landscape");
  const picture = document.querySelector("#solar-print");
  const image = document.querySelector("#plate-image");
  const lens = scene.querySelector(".solar-lens");
  const caption = document.querySelector(".plate-actions");
  const viewer = document.querySelector("#atlas-viewer");
  const viewport = viewer.querySelector(".viewport");
  const enlarged = viewport.querySelector("img");
  const zoom = viewer.querySelector("input");
  const output = viewer.querySelector("output");
  const presets = {
    paisagem: { x: 0.5, y: 0.5, zoom: 100 },
    sol: { x: 0.5, y: 0.12, zoom: 230 },
    viajante: { x: 0.35, y: 0.81, zoom: 320 },
    capa: { x: 0.5, y: 0.5, zoom: 100 },
  };
  const solar = { src: image.dataset.master, alt: image.alt };
  const buttons = viewer.querySelectorAll("[data-detail]");
  let cover, opener, detail, request = 0;

  function frame(x, y) {
    if (!viewer.open || !enlarged.naturalWidth) return;
    const fit = Math.min(
      viewport.clientWidth / enlarged.naturalWidth,
      viewport.clientHeight / enlarged.naturalHeight,
    );
    enlarged.style.width = (enlarged.naturalWidth * fit * Number(zoom.value)) / 100 + "px";
    output.value = zoom.value + "%";
    viewport.scrollLeft = enlarged.clientWidth * x - viewport.clientWidth / 2;
    viewport.scrollTop = enlarged.clientHeight * y - viewport.clientHeight / 2;
  }
  async function show(key) {
    const version = ++request;
    const source = key === "capa" ? cover : solar;
    const preset = presets[key];
    detail = key;
    viewer.querySelector("h2").textContent = key === "capa" ? "Capa do autor" : "O sol e o viajante";
    viewer.querySelector(".detail-picker").hidden = key === "capa";
    for (const button of buttons)
      button.setAttribute("aria-pressed", String(button.dataset.detail === key));
    zoom.value = preset.zoom;
    output.value = zoom.value + "%";
    enlarged.alt = source.alt;
    if (enlarged.getAttribute("src") !== source.src) enlarged.src = source.src;
    if (!viewer.open) viewer.showModal();
    try {
      await enlarged.decode();
      if (request !== version) return;
      frame(preset.x, preset.y);
      if (!still.matches && document.body.dataset.motion === "suave")
        enlarged.animate([{ opacity: 0.65 }, { opacity: 1 }], { duration: 220 });
    } catch {
      if (request === version) enlarged.alt = "Não foi possível carregar a gravura.";
    }
  }
  lens.hidden = false;
  lens.addEventListener("click", () => {
    opener = lens;
    show("sol");
  });
  caption.hidden = false;
  caption.addEventListener("click", (event) => {
    const button = event.target.closest("[data-detail]");
    if (!button) return;
    opener = button;
    show(button.dataset.detail);
  });
  for (const button of buttons)
    button.addEventListener("click", () => show(button.dataset.detail));
  zoom.addEventListener("input", () => {
    if (!enlarged.clientWidth) return;
    const x = viewport.scrollWidth > viewport.clientWidth
      ? (viewport.scrollLeft + viewport.clientWidth / 2) / enlarged.clientWidth : 0.5;
    const y = viewport.scrollHeight > viewport.clientHeight
      ? (viewport.scrollTop + viewport.clientHeight / 2) / enlarged.clientHeight : 0.5;
    detail = null;
    for (const button of buttons) button.setAttribute("aria-pressed", "false");
    frame(x, y);
  });
  new ResizeObserver(() => {
    if (!viewer.open) return;
    const target = presets[detail];
    frame(target?.x ?? 0.5, target?.y ?? 0.5);
  }).observe(viewport);
  viewer.addEventListener("close", () => {
    request++;
    opener?.focus({ preventScroll: true });
  });

  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const start = (Math.random() - 0.5) * 0.75;
  const drift = (percent) => scene.style.setProperty("--drift", percent + "%");
  drift(start);
  let bounds;
  scene.addEventListener("pointerenter", () => { bounds = scene.getBoundingClientRect(); });
  scene.addEventListener("pointermove", (event) => {
    if (!bounds || event.pointerType !== "mouse" || still.matches || document.body.dataset.motion !== "suave") return;
    drift(((event.clientX - bounds.left) / bounds.width - 0.5) * 0.9);
  });
  scene.addEventListener("pointerleave", () => drift(start));

  return {
    cover(url) {
      cover = { src: url, alt: "Paisagem escolhida pelo autor." };
      picture.querySelector("source").remove();
      image.removeAttribute("srcset");
      image.src = url;
      image.alt = cover.alt;
      scene.classList.add("author-cover");
      lens.hidden = true;
      document.querySelector("#plate-title").textContent = "Capa do autor";
      caption.querySelector('[data-detail="capa"]').hidden = false;
    },
  };
}
