import { store, reducedMotion } from "./store.js";

// Damped pendulum (swing about the cord pivot) plus a torsion spring for the flip.
const W0 = 2.5;          // natural frequency, rad/s (~2.5 s period)
const DAMP = 1.05;       // swing damping
const TWIST_K = 52;      // torsion stiffness
const TWIST_C = 6.2;     // torsion damping
const MAX_SWING = 0.85;  // rad

export function initKeytag() {
  const tag = document.querySelector("[data-keytag]");
  if (!tag) return;
  const swing = tag.querySelector("[data-keytag-swing]");
  const twist = tag.querySelector("[data-keytag-twist]");
  const hero = document.querySelector("[data-hero]");
  const stage = document.querySelector("[data-stage]");

  let theta = 0, omega = 0;
  let phi = 0, phiVel = 0, phiTarget = 0;
  let frame = 0, last = 0;
  let drag = null;
  let lastPointer = null;
  let lastScroll = window.scrollY;

  const render = () => {
    swing.style.setProperty("--theta", `${((theta * 180) / Math.PI).toFixed(3)}deg`);
    twist.style.setProperty("--phi", `${phi.toFixed(2)}deg`);
    // Specular highlight slides across the brushed face as the tag turns and swings.
    const sweep = Math.sin((phi * Math.PI) / 180);
    tag.style.setProperty("--lx", `${(32 + sweep * 46 - theta * 38).toFixed(1)}%`);
    tag.style.setProperty("--ly", `${(24 + Math.abs(theta) * 18).toFixed(1)}%`);
  };

  const settled = () =>
    !drag && Math.abs(theta) < 0.0006 && Math.abs(omega) < 0.0006 &&
    Math.abs(phi - phiTarget) < 0.05 && Math.abs(phiVel) < 0.05;

  const step = (now) => {
    frame = 0;
    const dt = Math.min(0.033, (now - (last || now)) / 1000) || 0.016;
    last = now;
    if (!drag) {
      omega += (-W0 * W0 * Math.sin(theta) - DAMP * omega) * dt;
      theta += omega * dt;
    }
    phiVel += (-TWIST_K * (phi - phiTarget) - TWIST_C * phiVel) * dt;
    phi += phiVel * dt;
    render();
    if (settled()) {
      theta = 0; omega = 0; phi = phiTarget; phiVel = 0;
      render();
      last = 0;
      return;
    }
    frame = requestAnimationFrame(step);
  };
  const run = () => { if (!frame && !reducedMotion.matches) frame = requestAnimationFrame(step); };
  const impulse = (dw) => {
    if (reducedMotion.matches) return;
    omega = Math.max(-2.2, Math.min(2.2, omega + dw));
    run();
  };

  // Mode flip: the tag turns on its cord to show the other engraved face.
  let lastMode = store.get().mode;
  phiTarget = phi = lastMode === "houseboat" ? 180 : 0;
  render();
  store.subscribe(({ mode }) => {
    if (mode === lastMode) return;
    lastMode = mode;
    phiTarget = mode === "houseboat" ? 180 : 0;
    if (reducedMotion.matches) { phi = phiTarget; render(); return; }
    impulse(mode === "houseboat" ? 0.35 : -0.35);
  });

  // Air from a passing pointer and the page moving give a subtle sway; nothing idles.
  hero?.addEventListener("pointermove", (e) => {
    if (drag || e.pointerType !== "mouse") return;
    const now = performance.now();
    if (lastPointer) {
      const r = twist.getBoundingClientRect();
      const near = Math.abs(e.clientX - (r.left + r.width / 2)) < r.width * 1.6 &&
        e.clientY > r.top - 140 && e.clientY < r.bottom + 60;
      const dtp = Math.max(8, now - lastPointer.t);
      if (near) impulse(-((e.clientX - lastPointer.x) / dtp) * 0.05);
    }
    lastPointer = { x: e.clientX, t: now };
  });
  window.addEventListener("scroll", () => {
    const dy = window.scrollY - lastScroll;
    lastScroll = window.scrollY;
    if (stage && stage.getBoundingClientRect().bottom > 0) impulse(Math.max(-30, Math.min(30, dy)) * 0.004);
  }, { passive: true });

  // Grab the tag and let it go.
  const pivot = () => {
    const r = tag.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top };
  };
  twist.addEventListener("pointerdown", (e) => {
    if (reducedMotion.matches) return;
    e.preventDefault();
    e.stopPropagation();
    twist.setPointerCapture(e.pointerId);
    drag = { samples: [] };
    run();
  });
  twist.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const p = pivot();
    const angle = -Math.atan2(e.clientX - p.x, Math.max(40, e.clientY - p.y));
    theta = Math.max(-MAX_SWING, Math.min(MAX_SWING, angle));
    drag.samples.push({ a: theta, t: performance.now() });
    if (drag.samples.length > 5) drag.samples.shift();
    run();
  });
  const release = () => {
    if (!drag) return;
    const s = drag.samples;
    omega = s.length > 1 ? (s[s.length - 1].a - s[0].a) / Math.max(0.016, (s[s.length - 1].t - s[0].t) / 1000) : 0;
    omega = Math.max(-3, Math.min(3, omega));
    drag = null;
    run();
  };
  twist.addEventListener("pointerup", release);
  twist.addEventListener("pointercancel", release);
  twist.addEventListener("click", (e) => e.stopPropagation());
}
