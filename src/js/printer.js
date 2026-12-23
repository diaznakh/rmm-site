import { store, reducedMotion } from "./store.js";
import { CODES } from "./mode.js";

const STEPS = 11;
const ADVANCE_MS = 95;
const PAUSE_MS = 55;

// Thermal heads feed in short motor steps, not one smooth slide.
export function feedSteps(el, { from = 0, to = 1, steps = STEPS } = {}) {
  return new Promise((resolve) => {
    if (reducedMotion.matches) { el.style.setProperty("--feed", String(to)); return resolve(); }
    const span = ADVANCE_MS + PAUSE_MS;
    const start = performance.now();
    const ease = (t) => 1 - Math.pow(1 - t, 3);
    const frame = (now) => {
      const elapsed = now - start;
      const i = Math.min(steps, Math.floor(elapsed / span));
      const within = Math.min(1, (elapsed - i * span) / ADVANCE_MS);
      const done = i >= steps;
      const progress = done ? 1 : (i + ease(within)) / steps;
      el.style.setProperty("--feed", String(from + (to - from) * progress));
      if (done) return resolve();
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
}

export function initPrinter() {
  const kot = document.querySelector("[data-kot]");
  if (!kot) return;
  const codeEl = kot.querySelector("[data-kot-code]");
  let busy = Promise.resolve();
  let printed = false;

  const print = () => feedSteps(kot).then(() => { printed = true; });

  const reprint = (mode) => {
    busy = busy.then(async () => {
      if (printed && !reducedMotion.matches) {
        kot.classList.add("is-torn");
        await new Promise((r) => setTimeout(r, 480));
        kot.style.transition = "none";
        kot.classList.remove("is-torn");
        kot.style.setProperty("--feed", "0");
        void kot.offsetHeight;
        kot.style.transition = "";
      }
      codeEl.textContent = CODES[mode].b;
      await print();
    });
  };

  codeEl.textContent = CODES[store.get().mode].b;
  const io = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) {
      io.disconnect();
      busy = busy.then(() => new Promise((r) => setTimeout(r, 650))).then(print);
    }
  });
  io.observe(kot.closest("[data-stage]") || kot);

  let lastMode = store.get().mode;
  store.subscribe(({ mode }) => {
    if (mode === lastMode) return;
    lastMode = mode;
    reprint(mode);
  });
}
