export function landscapes() {
  const hero = document.querySelector(".atlas"),
    img = hero.querySelector("img"),
    group = hero.querySelector("[role=group]");
  const descriptions = {
    relevo:
      "Gravura de uma cordilheira em tinta preta e papel marfim sob um céu vermelho.",
    horizonte: "Um viajante diante do rio, das montanhas e de um sol dourado.",
    capa: "Paisagem escolhida pelo autor.",
  };
  const viewer = document.querySelector("#atlas-viewer"),
    viewport = viewer.querySelector(".viewport"),
    zoom = viewer.querySelector("input"),
    enlarged = viewer.querySelector("img");
  const scale = () => {
    enlarged.style.width = zoom.value + "%";
    viewer.querySelector("output").textContent = zoom.value + "%";
  };
  zoom.oninput = scale;
  hero.querySelector(".loupe").onclick = () => {
    enlarged.src = img.src;
    enlarged.alt = img.alt;
    viewer.querySelector("h2").textContent = group.querySelector(
      "[aria-pressed=true]",
    ).textContent;
    viewer.showModal();
    scale();
    requestAnimationFrame(() => {
      viewport.scrollLeft = (viewport.scrollWidth - viewport.clientWidth) / 2;
      viewport.scrollTop = (viewport.scrollHeight - viewport.clientHeight) / 2;
    });
  };
  function choose(button) {
    hero.dataset.plate = button.dataset.scene;
    img.src = button.dataset.image;
    img.alt = descriptions[button.dataset.scene];
    for (const b of group.querySelectorAll("button"))
      b.setAttribute("aria-pressed", String(b === button));
  }
  group.onclick = (e) => {
    const b = e.target.closest("button");
    if (b) choose(b);
  };
  function position(x) {
    hero.style.setProperty("--sky", x + "%");
  }
  position(45 + Math.random() * 10);
  hero.querySelector(".plate").onpointermove = (e) => {
    if (
      e.pointerType === "mouse" &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches &&
      document.body.dataset.motion !== "estática"
    ) {
      const box = e.currentTarget.getBoundingClientRect();
      position(44 + (12 * (e.clientX - box.left)) / box.width);
    }
  };
  return {
    cover(url) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = "Capa";
      b.dataset.scene = "capa";
      b.dataset.image = url;
      group.append(b);
      choose(b);
    },
  };
}
