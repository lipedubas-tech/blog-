export function landscapes() {
  const scene = document.querySelector(".landscape");
  const picture = document.querySelector("#solar-print");
  const image = document.querySelector("#plate-image");
  const nightLayer = picture.querySelector(".night-layer");
  const skySwitch = scene.querySelector(".sky-switch");
  const moonPath = picture.querySelector(".moon-path");
  const tigerLens = document.querySelector(".tiger-lens");
  const tigers = document.querySelector(".network-tigers");
  const caption = document.querySelector(".plate-actions");
  const viewer = document.querySelector("#atlas-viewer");
  const viewport = viewer.querySelector(".viewport");
  const enlarged = viewport.querySelector("img");
  const viewerPlate = viewport.querySelector(".viewer-plate");
  const zoom = viewer.querySelector("input");
  const output = viewer.querySelector("output");
  const presets = {
    paisagem: { x: 0.5, y: 0.5, zoom: 100 },
    sol: { x: 0.5, y: 0.12, zoom: 230 },
    viajante: { x: 0.35, y: 0.81, zoom: 320 },
    capa: { x: 0.5, y: 0.5, zoom: 100 },
    lua: { x: 0.5, y: 0.5, zoom: 100 },
    tigres: { x: 0.52, y: 0.48, zoom: 180 },
  };
  const solar = { src: image.dataset.master, alt: image.alt, title: "O sol e o viajante" };
  const nightscape = { src: solar.src, alt: "Uma lua com crateras azuis e ocres ilumina as montanhas e um viajante a cavalo.", title: "A lua e o viajante" };
  const moon = { src: image.dataset.moon, alt: "Disco lunar inteiro, com mares azuis, crateras claras e veios de ocre.", title: nightscape.title };
  const engraving = { src: tigers.dataset.master, alt: tigers.alt, title: "Os três tigres" };
  const buttons = viewer.querySelectorAll("[data-detail]");
  let night = false, cover, opener, detail, view, request = 0;

  function prepareNight() {
    const terrain = image.parentElement.cloneNode(true);
    const mountains = terrain.querySelector("img");
    mountains.removeAttribute("id");
    mountains.removeAttribute("fetchpriority");
    mountains.alt = "";
    const disc = new Image(748, 744);
    disc.className = "moon-disc";
    disc.alt = "";
    disc.onload = () => moonPath.classList.add("developed");
    disc.src = moon.src;
    nightLayer.append(terrain);
    moonPath.append(disc);
  }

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
    view = key;
    const plates = { capa: cover, tigres: engraving, sol: night ? moon : solar };
    const source = plates[key] || (night ? nightscape : solar);
    detail = source === moon ? "lua" : key;
    const preset = presets[detail];
    viewer.querySelector("h2").textContent = source.title;
    viewer.querySelector(".detail-picker").hidden = key === "capa" || key === "tigres";
    viewerPlate.classList.toggle("lunar-print", source === nightscape);
    enlarged.classList.toggle("moon-disc", source === moon);
    viewport.classList.toggle("ink-view", key === "tigres");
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
  skySwitch.hidden = false;
  tigerLens.hidden = false;
  tigerLens.addEventListener("click", () => {
    opener = tigerLens;
    show("tigres");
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
    setNight(value) {
      night = value;
      const plate = night ? nightscape : solar;
      if (!cover) {
        if (night && !nightLayer.firstElementChild) prepareNight();
        picture.classList.toggle("lunar-print", night);
        image.alt = plate.alt;
        document.querySelector("#plate-title").textContent = plate.title;
      }
      skySwitch.firstElementChild.textContent = night ? "Ver amanhecer" : "Ver anoitecer";
      caption.querySelector('[data-detail="sol"]').setAttribute("aria-label", night ? "Ampliar a lua" : "Ampliar o sol");
      for (const button of document.querySelectorAll('[data-detail="sol"]'))
        button.textContent = night ? "Lua" : "Sol";
      if (viewer.open && view !== "capa" && view !== "tigres") show(view);
    },
    cover(url) {
      cover = { src: url, alt: "Paisagem escolhida pelo autor.", title: "Capa do autor" };
      picture.classList.remove("lunar-print");
      nightLayer.replaceChildren();
      picture.querySelector("source").remove();
      image.removeAttribute("srcset");
      image.src = url;
      image.alt = cover.alt;
      scene.classList.add("author-cover");
      skySwitch.hidden = true;
      document.querySelector("#plate-title").textContent = "Capa do autor";
      caption.querySelector('[data-detail="capa"]').hidden = false;
    },
  };
}
