// O Retorno: um filme de 10,7 s. Nas telas largas, ele cobre a janela e pousa no quadro da
// gravura da capa. Nas composições verticais, cobre a tela deitado (girado) e se dissolve na capa.
const opening = document.querySelector("#opening");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
// A mesma condição que troca a gravura da capa pela composição vertical em index.astro.
const vertical = matchMedia("(max-width: 650px) and (orientation: portrait), (max-aspect-ratio: 4/5)");
const replay = new URLSearchParams(location.search).get("abertura") === "1";
const seenKey = "fel.abertura.retorno";
// 256 quadros a 24 por segundo. O último segundo é a própria gravura, parada.
const filmLength = 256 / 24;
const cover = () => document.querySelector("#inicio:first-child .landscape:not(.author-cover)");

function eligible() {
  if (window !== window.top || (location.hash && location.hash !== "#inicio") ||
      scrollY > 1 || new URLSearchParams(location.search).has("assunto")) return false;
  if (replay) return true;
  if (motion.matches || navigator.connection?.saveData) return false;
  try { return !sessionStorage.getItem(seenKey); } catch { return false; }
}

// Um toque, a rolagem, as teclas de leitura ou a troca de aba liberam a leitura.
// `stop(true)` só chega quando o filme termina sozinho.
function session(stop) {
  const events = new AbortController();
  const { signal } = events;
  let limit, ended = false;
  const finish = (natural = false) => {
    if (ended) return;
    ended = true;
    events.abort();
    clearTimeout(limit);
    stop(natural === true);
  };
  const on = (target, name, handler = () => finish()) =>
    target.addEventListener(name, handler, { signal, passive: true });
  const deadline = (ms) => {
    clearTimeout(limit);
    limit = setTimeout(finish, ms);
  };
  on(opening, "click");
  on(window, "wheel");
  on(window, "touchmove");
  on(window, "scroll");
  on(window, "hashchange");
  on(window, "pagehide");
  on(document, "visibilitychange", () => { if (document.hidden) finish(); });
  on(window, "keydown", (e) => {
    if (["Escape", "Tab", " ", "Enter", "ArrowDown", "PageDown", "End"].includes(e.key)) finish();
  });
  if (!replay) on(motion, "change");
  try { sessionStorage.setItem(seenKey, "1"); } catch { /* sessão privada */ }
  opening.hidden = false;
  deadline(2400);
  return { finish, on, signal, deadline };
}

function playFilm(plate) {
  const film = document.createElement("video");
  // O título espera o fim do filme, inclusive na passagem para a noite no tema escuro.
  const start = document.querySelector("#inicio");
  let frame, landing = false;
  const s = session((natural) => {
    cancelAnimationFrame(frame);
    const close = () => {
      film.pause();
      film.replaceChildren();
      film.removeAttribute("src");
      film.load();
      film.remove();
      opening.classList.remove("film", "vertical", "rodando", "pousando", "dissolvendo", "noite", "saindo");
      opening.style.removeProperty("--elapsed");
      opening.hidden = true;
    };
    start.classList.remove("vinheta");
    if (!natural) {
      opening.classList.add("saindo");
      return setTimeout(close, 320);
    }
    close();
    // O nome surge depois do filme, como o último gesto da abertura.
    start.classList.add("retorno");
    setTimeout(() => start.classList.remove("retorno"), 1400);
  });
  start.classList.add("vinheta");
  // Nas telas largas, o filme usa o corte da gravura; nas verticais, cobre a tela girado.
  const fit = () => {
    opening.classList.toggle("vertical", vertical.matches);
    film.style.objectPosition = vertical.matches ? "" : getComputedStyle(plate).objectPosition;
  };
  const place = (r) => Object.assign(film.style, {
    inset: "auto", left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px",
  });
  const duration = () => (Number.isFinite(film.duration) ? film.duration : filmLength);
  // O último segundo é a capa: o filme encolhe até o quadro da gravura e some sobre ela.
  function land() {
    landing = true;
    fit();
    place(film.getBoundingClientRect());
    void film.offsetWidth;
    opening.classList.add("pousando");
    place(plate.getBoundingClientRect());
    s.deadline(4000);
    setTimeout(() => {
      if (s.signal.aborted) return;
      // No tema escuro, o dia da gravura se desfaz na noite da capa antes do título.
      if (!document.body.classList.contains("dark")) return s.finish(true);
      opening.classList.add("noite");
      setTimeout(() => s.finish(true), 1250);
    }, 950);
  }
  // A capa vertical tem outra composição da gravura: o filme girado se dissolve sobre ela.
  function dissolve() {
    landing = true;
    opening.classList.add("pousando", "dissolvendo");
    s.deadline(4000);
    setTimeout(() => s.finish(true), 1250);
  }
  function tick() {
    if (s.signal.aborted) return;
    if (document.body.dataset.motion !== "suave" || !cover()) return s.finish();
    opening.style.setProperty("--elapsed", Math.min(1, film.currentTime / duration()));
    if (!landing && film.currentTime >= duration() - .95) (vertical.matches ? dissolve : land)();
    frame = requestAnimationFrame(tick);
  }

  film.muted = film.defaultMuted = film.playsInline = film.disablePictureInPicture = true;
  film.preload = "auto";
  film.setAttribute("aria-hidden", "true");
  film.poster = new URL("art/retorno-olho.webp", import.meta.url).href;
  // H.264 para todos; VP9 para os navegadores Chromium sem H.264.
  for (const [file, type] of [["retorno.mp4", 'video/mp4; codecs="avc1.640020"'],
    ["retorno.webm", 'video/webm; codecs="vp9"']]) {
    const source = document.createElement("source");
    source.src = new URL("art/" + file, import.meta.url).href;
    source.type = type;
    film.append(source);
  }
  fit();
  opening.classList.add("film");
  opening.prepend(film);
  s.on(film.lastElementChild, "error");
  let started = false;
  s.on(film, "playing", () => {
    started = true;
    s.deadline((duration() - film.currentTime + 3) * 1000);
  });
  // Uma parada no meio do filme libera a leitura; antes do primeiro quadro, vale o prazo de 2,4 s.
  s.on(film, "waiting", () => { if (started && !landing) s.deadline(1800); });
  // Girar o aparelho troca o enquadramento; durante o pouso, encerra.
  s.on(vertical, "change", () => { if (landing) s.finish(); else fit(); });
  s.on(window, "resize", () => { if (landing) s.finish(); });
  requestAnimationFrame(() => opening.classList.add("rodando"));
  film.play().catch(() => s.finish());
  frame = requestAnimationFrame(tick);
}

if (eligible()) {
  const plate = document.querySelector("#plate-image");
  if (plate) playFilm(plate);
}
