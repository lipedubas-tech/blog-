export function landscapes() {
  const scene = document.querySelector(".landscape");
  const picture = document.querySelector("#solar-print");
  const image = document.querySelector("#plate-image");
  const nightLayer = picture.querySelector(".night-layer");
  const dayAlt = image.alt;
  const nightAlt = "Uma lua com crateras azuis e ocres ilumina as montanhas e um viajante a cavalo.";
  let customCover = false;

  function prepareNight() {
    const terrain = image.parentElement.cloneNode(true);
    const mountains = terrain.querySelector("img");
    mountains.removeAttribute("id");
    mountains.removeAttribute("fetchpriority");
    mountains.alt = "";
    const disc = new Image(748, 744);
    disc.className = "moon-disc";
    disc.alt = "";
    disc.onload = () => disc.classList.add("developed");
    disc.src = image.dataset.moon;
    nightLayer.append(terrain, disc);
  }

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
    setNight(night) {
      if (customCover) return;
      if (night && !nightLayer.firstElementChild) prepareNight();
      picture.classList.toggle("lunar-print", night);
      image.alt = night ? nightAlt : dayAlt;
    },
    cover(url) {
      customCover = true;
      picture.classList.remove("lunar-print");
      nightLayer.replaceChildren();
      picture.querySelector("source").remove();
      image.removeAttribute("srcset");
      image.src = url;
      image.alt = "Paisagem escolhida pelo autor.";
      scene.classList.add("author-cover");
    },
  };
}
