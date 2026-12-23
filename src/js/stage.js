import { reducedMotion, finePointer } from "./store.js";

const BASE = { rx: -14, ry: -17 };
const STAGE_W = 980;
const STAGE_H = 660;
const PERSPECTIVE = 1700;
const ORIGIN = { x: STAGE_W / 2, y: STAGE_H / 2 };

const rad = (d) => (d * Math.PI) / 180;
const rotX = ([x, y, z], a) => [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
const rotY = ([x, y, z], a) => [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)];

export function initStage() {
  const hero = document.querySelector("[data-hero]");
  const stage = document.querySelector("[data-stage]");
  if (!hero || !stage) return;
  const world = stage.querySelector("[data-stage-world]");
  const closeBtn = stage.querySelector("[data-stage-close]");
  const devices = [...stage.querySelectorAll("[data-device]")];

  const cur = { rx: BASE.rx, ry: BASE.ry, wy: 0, p: 0, gx: 30 };
  const tgt = { ...cur };
  let pointer = { nx: 0, ny: 0 };
  let frame = 0;
  let focused = null;

  const fit = () => {
    stage.style.setProperty("--fit", String(stage.clientWidth / (STAGE_W * 0.92)));
  };
  new ResizeObserver(fit).observe(stage);
  fit();

  const write = () => {
    stage.style.setProperty("--rx", `${cur.rx.toFixed(3)}deg`);
    stage.style.setProperty("--ry", `${cur.ry.toFixed(3)}deg`);
    stage.style.setProperty("--wy", `${cur.wy.toFixed(2)}px`);
    stage.style.setProperty("--p", cur.p.toFixed(4));
    stage.style.setProperty("--gx", `${cur.gx.toFixed(1)}%`);
  };

  const computeTargets = () => {
    const rect = hero.getBoundingClientRect();
    const p = reducedMotion.matches ? 0 : Math.min(1, Math.max(0, -rect.top / (rect.height * 0.85)));
    const tilt = focused || reducedMotion.matches ? { nx: 0, ny: 0 } : pointer;
    tgt.ry = BASE.ry + tilt.nx * 7;
    tgt.rx = BASE.rx + tilt.ny * 5 - p * 14;
    tgt.wy = -p * 56;
    tgt.p = focused ? 0 : p;
    tgt.gx = 30 + tilt.nx * 22 + p * 18;
  };

  const tick = () => {
    frame = 0;
    computeTargets();
    let moving = false;
    for (const k of Object.keys(cur)) {
      const d = tgt[k] - cur[k];
      if (Math.abs(d) > 0.002) {
        cur[k] += d * 0.12;
        moving = true;
      } else cur[k] = tgt[k];
    }
    write();
    if (moving) frame = requestAnimationFrame(tick);
  };
  const kick = () => { if (!frame) frame = requestAnimationFrame(tick); };

  if (finePointer.matches) {
    hero.addEventListener("pointermove", (e) => {
      const r = stage.getBoundingClientRect();
      pointer = {
        nx: Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1)),
        ny: Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1)),
      };
      kick();
    });
    hero.addEventListener("pointerleave", () => { pointer = { nx: 0, ny: 0 }; kick(); });
  }
  window.addEventListener("scroll", () => {
    if (focused && hero.getBoundingClientRect().top < -120) unfocus();
    kick();
  }, { passive: true });

  // Bring a model to the front of the camera, counter-rotating the world tilt.
  const focusTransform = (el) => {
    const x = parseFloat(el.style.getPropertyValue("--x"));
    const y = parseFloat(el.style.getPropertyValue("--y"));
    const w = parseFloat(el.style.getPropertyValue("--w"));
    const h = parseFloat(el.style.getPropertyValue("--h"));
    const extraH = el.dataset.device === "printer" ? 200 : 0;
    const scale = Math.min(1.5, (STAGE_W * 0.8) / w, (STAGE_H * 0.82) / (h + extraH));
    const z = Math.min(760, PERSPECTIVE * (1 - 1 / scale));
    const target = [0, (el.dataset.device === "printer" ? 70 : -10), z];
    const centre = [x + w / 2 - ORIGIN.x, y + h / 2 - ORIGIN.y, 0];
    // t = R^-1 · target − centre, with R = rotateX(rx)·rotateY(ry)
    const inv = rotY(rotX(target, rad(-BASE.rx)), rad(-BASE.ry));
    const t = [inv[0] - centre[0], inv[1] - centre[1], inv[2] - centre[2]];
    return `translate3d(${t[0].toFixed(1)}px, ${t[1].toFixed(1)}px, ${t[2].toFixed(1)}px) rotateY(${-BASE.ry}deg) rotateX(${-BASE.rx}deg)`;
  };

  function focus(el) {
    if (focused === el) return unfocus();
    if (focused) { focused.classList.remove("is-focused"); focused.style.transform = ""; focused.setAttribute("aria-pressed", "false"); }
    focused = el;
    el.classList.add("is-focused");
    el.setAttribute("aria-pressed", "true");
    el.style.transform = focusTransform(el);
    stage.classList.add("is-focused");
    closeBtn.hidden = false;
    kick();
  }

  function unfocus() {
    if (!focused) return;
    focused.classList.remove("is-focused");
    focused.setAttribute("aria-pressed", "false");
    focused.style.transform = "";
    const was = focused;
    focused = null;
    stage.classList.remove("is-focused");
    closeBtn.hidden = true;
    if (stage.contains(document.activeElement) && document.activeElement === closeBtn) was.focus({ preventScroll: true });
    kick();
  }

  devices.forEach((el) => {
    el.setAttribute("aria-pressed", "false");
    el.addEventListener("click", (e) => { e.stopPropagation(); focus(el); });
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); focus(el); }
    });
  });
  stage.addEventListener("click", (e) => {
    if (focused && !e.target.closest("[data-device], [data-keytag]")) unfocus();
  });
  closeBtn.addEventListener("click", (e) => { e.stopPropagation(); unfocus(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") unfocus(); });

  write();
  kick();
}
