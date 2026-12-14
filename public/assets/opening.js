// O Retorno — duas gravuras de 1254 × 627 e um último plano ao vivo.
const opening = document.querySelector("#opening");
const canvas = opening.querySelector("canvas");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const replay = new URLSearchParams(location.search).get("abertura") === "1";
const seenKey = "fel.abertura.retorno";
const length = 7.8;

function eligible() {
  if (window !== window.top || (location.hash && location.hash !== "#inicio") ||
      scrollY > 1 || new URLSearchParams(location.search).has("assunto")) return false;
  if (replay) return true;
  if (motion.matches || navigator.connection?.saveData) return false;
  try { return !sessionStorage.getItem(seenKey); } catch { return false; }
}

function play() {
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return;
  const events = new AbortController();
  const { signal } = events;
  let frame, limit, start, previous = -100;
  const finish = () => {
    events.abort();
    cancelAnimationFrame(frame);
    clearTimeout(limit);
    opening.hidden = true;
    canvas.width = canvas.height = 0;
  };
  const on = (target, name, handler = finish) =>
    target.addEventListener(name, handler, { signal, passive: true });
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
  limit = setTimeout(finish, 2400);

  const image = new Image();
  image.src = new URL("art/retorno.webp", import.meta.url).href;
  image.decode().then(() => {
    if (signal.aborted) return;
    clearTimeout(limit);
    limit = setTimeout(finish, (length + 1) * 1000);
    const lake = prepareLake(image);
    const size = () => {
      const w = opening.clientWidth, h = opening.clientHeight;
      const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(1900000 / (w * h)));
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
    };
    size();
    on(window, "resize", size);
    function render(now) {
      if (signal.aborted) return;
      start ??= now;
      const t = (now - start) / 1000;
      if (t >= length || document.body.dataset.motion !== "suave" ||
          !document.querySelector("#inicio:first-child .landscape:not(.author-cover)")) return finish();
      frame = requestAnimationFrame(render);
      if (now - previous < 1000 / 32) return;
      previous = now;
      draw(ctx, image, lake, t, canvas.width, canvas.height);
      opening.style.setProperty("--elapsed", t / length);
      opening.style.opacity = 1 - ease(6.25, length, t);
    }
    frame = requestAnimationFrame(render);
  }).catch(finish);
}

function ease(a, b, x) {
  const p = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return p * p * (3 - 2 * p);
}

// A margem extra de céu acomoda os enquadramentos verticais.
function prepareLake(image) {
  const plate = document.createElement("canvas");
  plate.width = 1254;
  plate.height = 1427;
  const c = plate.getContext("2d");
  c.drawImage(image, 825, 630, 144, 82, 0, 0, 1254, 810);
  c.drawImage(image, 0, 627, 1254, 627, 0, 800, 1254, 627);
  const sky = c.createLinearGradient(0, 0, 0, 900);
  sky.addColorStop(0, "#020d2d");
  sky.addColorStop(.78, "#082970ed");
  sky.addColorStop(.89, "#0a338c");
  sky.addColorStop(1, "#0a338c00");
  c.fillStyle = sky;
  c.fillRect(0, 0, 1254, 900);
  return plate;
}

function glow(c, x, y, radius, color) {
  const g = c.createRadialGradient(x, y, 0, x, y, radius);
  g.addColorStop(0, color);
  g.addColorStop(1, "rgba(255,185,62,0)");
  c.fillStyle = g;
  c.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
}

function star(c, x, y, r) {
  c.save();
  c.translate(x, y);
  glow(c, 0, 0, r * 3.4, "#ffba495e");
  c.fillStyle = "#fff2bd";
  c.beginPath();
  for (let i = 0; i < 4; i++) {
    c.lineTo(r, 0);
    c.lineTo(r * .1, r * .1);
    c.rotate(Math.PI / 2);
  }
  c.closePath();
  c.fill();
  glow(c, 0, 0, r * .38, "#ffffff");
  c.restore();
}

// Fios da crina seguem o vento sobre as linhas da gravura.
function mane(c, t) {
  for (let i = 0; i < 35; i++) {
    const y = 14 + i * 3.7;
    const wind = 14 * Math.sin(t * 2.8 + i * .19);
    c.strokeStyle = i % 4 ? "#1848909c" : "#d2ad686e";
    c.lineWidth = i % 3 ? .85 : 1.6;
    c.beginPath();
    c.moveTo(538 - i * 2, y - 42);
    c.bezierCurveTo(390, y + 165 + wind, 213, y - 135, -8, y + 40 + 2 * wind);
    c.stroke();
  }
}

function ripples(c, t) {
  // Os reflexos ficam mais largos perto da margem.
  for (let i = 0; i < 172; i++) {
    const depth = ((i * 71) % 173) / 173;
    const phase = i * 11 + t * (2 + depth);
    const glint = .5 + .5 * Math.sin(phase);
    const x = (i % 3 ? 1043 + 32 * depth * Math.cos(i * 5) : 906 + i * 29 % 330)
      + 5 * Math.sin(phase * .68);
    const y = 339 + 175 * depth + 1.5 * Math.cos(phase);
    const span = (4 + 26 * depth) * glint;
    c.fillStyle = i % 3 ? "rgba(255,218,130," + glint * .84 + ")" : "#a2cbff5a";
    c.fillRect(x - span / 2, y, span, .6 + depth * 1.15);
    if (i % 3 === 0) c.fillRect(346 + i % 146, y - 2, span, 1);
  }
}

function draw(c, horse, lake, t, w, h) {
  const unit = Math.min(w, h);
  const approach = ease(0, 2.95, t);
  const retreat = 1 - (1 - ease(2.65, 6.95, t)) ** 2;
  const cut = ease(2.4, 3.12, t);
  const light = ease(5.65, 7.48, t);
  const dark = document.body.classList.contains("dark");
  const x = w * (.545 + .045 * approach);
  const y = h * (.42 - .09 * approach);
  c.fillStyle = "#04102b";
  c.fillRect(0, 0, w, h);
  if (cut < 1) {
    c.save();
    c.globalAlpha = ease(0, .7, t) * (1 - ease(2.05, 2.82, t));
    c.translate(x, y);
    const s = Math.max(w / 1246, h / 617) * (1.035 + .77 * approach);
    c.scale(s, s);
    c.translate(-684, -263);
    c.drawImage(horse, 0, 0, 1254, 626, 0, 0, 1254, 626);
    mane(c, t);
    c.restore();
  }
  let sx = x, sy = y;
  if (cut > 0) {
    const base = Math.max(w / 1246, h / 1220);
    const scale = base + (Math.max(base * 1.6, w / 475, h * .68 / 566) - base) * (1 - retreat);
    const framing = Math.min(w * .51 - 762 * base, w * .89 - 1044 * base);
    const left = Math.min(-3 * base, Math.max(w - 1251 * base, framing));
    const top = Math.max(h - 624 * base, h * .08 - 57 * base);
    sx += (left + 1044 * base - x) * retreat;
    sy += (top + 57 * base - y) * retreat;
    c.save();
    c.globalAlpha = cut;
    c.translate(sx, sy);
    c.scale(scale, scale);
    c.translate(-1044, -57);
    c.drawImage(lake, 0, -800);
    ripples(c, t);
    c.restore();
  }
  // Poeira no primeiro plano e pontos de luz distantes sobre o lago.
  c.save();
  c.globalAlpha = ease(.05, .85, t);
  for (let i = 0; i < 95; i++) {
    const depth = (i * 37 % 97) / 97;
    const px = w * ((i * .618 + 1 - t * (.004 + .021 * depth) * (1 - cut)) % 1);
    const py = h * ((i * .763 + .004 * Math.cos(i + t)) % 1);
    if (cut > .5 && py > sy - unit * .03) continue;
    c.fillStyle = "rgba(255,226,162," + (.19 + .18 * Math.sin(i * 17 + t * 1.8)) + ")";
    c.beginPath();
    c.arc(px, py, unit * (.00055 + .0015 * depth ** 3), 0, Math.PI * 2);
    c.fill();
  }
  const pulse = Math.exp(-(((t - 2.68) / .42) ** 2));
  star(c, sx, sy, unit * (.021 + .005 * Math.sin(4 * t) + pulse * .07 + light * .18));
  if (light > 0) glow(c, sx, sy, unit * light * 2.5, dark ? "#deeaffdb" : "#ffeabcfa");
  c.restore();
}
if (eligible()) play();
