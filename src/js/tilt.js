import { reducedMotion, finePointer } from "./store.js";

// Tactile tilt: the object leans toward the pointer and the light follows.
export function initTilt() {
  document.querySelectorAll("[data-tilt]").forEach((stage) => {
    const max = Number(stage.dataset.tiltMax || 9);
    const cur = { x: 0, y: 0 };
    const tgt = { x: 0, y: 0 };
    let frame = 0;

    const tick = () => {
      frame = 0;
      cur.x += (tgt.x - cur.x) * 0.14;
      cur.y += (tgt.y - cur.y) * 0.14;
      stage.style.setProperty("--tx", `${(-cur.y * max).toFixed(3)}deg`);
      stage.style.setProperty("--ty", `${(cur.x * max).toFixed(3)}deg`);
      stage.style.setProperty("--lx", `${(50 + cur.x * 40).toFixed(1)}%`);
      stage.style.setProperty("--ly", `${(30 + cur.y * 30).toFixed(1)}%`);
      stage.style.setProperty("--gx", `${(34 + cur.x * 24).toFixed(1)}%`);
      if (Math.abs(tgt.x - cur.x) > 0.001 || Math.abs(tgt.y - cur.y) > 0.001) frame = requestAnimationFrame(tick);
    };
    const kick = () => { if (!frame) frame = requestAnimationFrame(tick); };

    if (!finePointer.matches || reducedMotion.matches) return;
    stage.addEventListener("pointermove", (e) => {
      const r = stage.getBoundingClientRect();
      tgt.x = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
      tgt.y = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
      kick();
    });
    stage.addEventListener("pointerleave", () => { tgt.x = 0; tgt.y = 0; kick(); });
  });

  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); }
    });
  }, { threshold: 0.18, rootMargin: "0px 0px -8% 0px" });
  document.querySelectorAll("[data-reveal], .chart").forEach((el) => io.observe(el));
}
