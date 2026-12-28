import "./styles/main.css";
import { CHAPTERS } from "./three/chapters.js";
import { initSimulator } from "./ui/simulator.js";
import { initNav, initDemoForm, initReveals } from "./ui/nav.js";

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const isMobile = window.matchMedia("(max-width: 820px)").matches;
const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

initNav();
initDemoForm();
initReveals();

/* Smooth scroll (Lenis) — skip on reduced motion / coarse mobile */
let lenis = null;
async function initLenis() {
  if (reduceMotion || isMobile) return;
  const { default: Lenis } = await import("lenis");
  lenis = new Lenis({
    duration: 1.1,
    smoothWheel: true,
    touchMultiplier: 1.4,
  });
  function raf(time) {
    lenis.raf(time);
    requestAnimationFrame(raf);
  }
  requestAnimationFrame(raf);
}
void initLenis()
  .then(() => {
    // Expose for QA / programmatic chapter jumps without fighting Lenis
    if (lenis) window.__rmmLenis = lenis;
  })
  .catch(() => {});

const canvas = document.getElementById("webgl-stage");
const experience = document.getElementById("experience");
const walkthrough = document.getElementById("walkthrough");
const chapterCopy = document.getElementById("chapter-copy");
const chapterNum = document.getElementById("chapter-num");
const chapterTitle = document.getElementById("chapter-title");
const chapterBody = document.getElementById("chapter-body");
const stageCounter = document.getElementById("stage-counter");
const stageLabel = document.getElementById("stage-label");
const phaseBadge = document.getElementById("phase-badge");
const dotsWrap = document.getElementById("chapter-dots");
const fallback = document.getElementById("device-fallback");
const heroHud = document.getElementById("hero-hud");

const useWebGL =
  canvas &&
  !reduceMotion &&
  (() => {
    try {
      const c = document.createElement("canvas");
      return !!(c.getContext("webgl") || c.getContext("experimental-webgl"));
    } catch {
      return false;
    }
  })();

document.documentElement.classList.toggle("has-webgl", useWebGL);
document.documentElement.classList.toggle("no-webgl", !useWebGL);

let stage = null;
let activeIdx = -2;

function setChapterUI(idx, ch) {
  if (idx < 0) {
    experience?.setAttribute("data-mode", "hero");
    chapterCopy?.classList.remove("is-active");
    heroHud?.classList.add("is-active");
    if (phaseBadge) phaseBadge.textContent = "PHASE 00";
    if (stageCounter) stageCounter.textContent = "00 / 13";
    if (stageLabel) stageLabel.textContent = "Hero";
    dotsWrap?.querySelectorAll(".chapter-dot").forEach((d) => {
      d.classList.remove("is-active");
      d.setAttribute("aria-selected", "false");
    });
    return;
  }
  experience?.setAttribute("data-mode", "walkthrough");
  heroHud?.classList.remove("is-active");
  chapterCopy?.classList.add("is-active");
  if (chapterNum) chapterNum.textContent = ch.num;
  if (chapterTitle) chapterTitle.innerHTML = ch.titleHtml;
  if (chapterBody) chapterBody.textContent = ch.body;
  if (stageCounter) {
    stageCounter.textContent = `${ch.num} / ${String(CHAPTERS.length).padStart(2, "0")}`;
  }
  if (stageLabel) stageLabel.textContent = ch.label;
  if (phaseBadge) phaseBadge.textContent = `PHASE ${ch.num}`;
  dotsWrap?.querySelectorAll(".chapter-dot").forEach((d, i) => {
    d.classList.toggle("is-active", i === idx);
    d.setAttribute("aria-selected", i === idx ? "true" : "false");
  });
  if (fallback) {
    fallback.querySelectorAll("[data-phone]").forEach((el) => {
      el.classList.toggle("is-active", el.dataset.phone === ch.phone);
    });
    fallback.querySelectorAll("[data-tablet]").forEach((el) => {
      el.classList.toggle(
        "is-active",
        ch.tablet ? el.dataset.tablet === ch.tablet : el.dataset.tablet === "idle"
      );
    });
    fallback.dataset.layout = ch.layout;
  }
}

if (dotsWrap) {
  CHAPTERS.forEach((ch, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chapter-dot";
    btn.setAttribute("role", "tab");
    btn.setAttribute("aria-label", `${ch.num} ${ch.label}`);
    btn.addEventListener("click", () => scrollToChapter(idx));
    dotsWrap.appendChild(btn);
  });
}

function scrollToChapter(idx) {
  if (!walkthrough) return;
  const rect = walkthrough.getBoundingClientRect();
  const startY = window.scrollY + rect.top - 72;
  const scrollable = Math.max(1, walkthrough.offsetHeight - window.innerHeight);
  const top = startY + (idx / (CHAPTERS.length - 1)) * scrollable;
  if (lenis) lenis.scrollTo(top, { duration: reduceMotion ? 0 : 1.1 });
  else window.scrollTo({ top, behavior: reduceMotion ? "auto" : "smooth" });
}

document.querySelectorAll("[data-jump-chapter]").forEach((btn) => {
  btn.addEventListener("click", () =>
    scrollToChapter(Number(btn.dataset.jumpChapter))
  );
});

function syncWalkthroughHeight() {
  if (!walkthrough) return;
  const step = Math.max(
    isMobile ? 320 : 420,
    Math.round(window.innerHeight * (isMobile ? 0.55 : 0.7))
  );
  walkthrough.style.height = `${window.innerHeight + step * (CHAPTERS.length - 1)}px`;
}

function updateScrollDriver() {
  if (!experience || !walkthrough) return;
  const expRect = experience.getBoundingClientRect();
  const wtRect = walkthrough.getBoundingClientRect();
  const vh = window.innerHeight;

  const pillars = document.getElementById("pillars");
  const simulator = document.getElementById("simulator");
  const inExperience = expRect.bottom > vh * 0.15 && expRect.top < vh;
  const pastWalkthrough = wtRect.bottom < vh * 0.35;
  // Keep canvas alive as atmospheric backdrop through pillars/simulator; idle deeper down
  const deepContent = simulator
    ? simulator.getBoundingClientRect().bottom < 0
    : pastWalkthrough;
  stage?.setIdle(deepContent || document.hidden);

  // Dim devices / lift calm atmosphere once pillars enter view
  if (pillars && stage) {
    const pRect = pillars.getBoundingClientRect();
    const pillarsVis = Math.min(
      1,
      Math.max(0, (vh - pRect.top) / (vh * 0.55))
    );
    stage.setAtmosphereDim(1 - pillarsVis * 0.45);
  }

  let t = -0.2;
  if (wtRect.top <= 72) {
    const scrollable = Math.max(1, walkthrough.offsetHeight - vh);
    t = Math.min(1, Math.max(0, (72 - wtRect.top) / scrollable));
  } else {
    const heroBlend = Math.min(
      1,
      Math.max(0, (vh * 0.55 - (wtRect.top - vh * 0.45)) / (vh * 0.55))
    );
    t = -0.2 + heroBlend * 0.2;
  }

  // After walkthrough finishes, hold last chapter pose lightly faded via dim
  if (pastWalkthrough && inExperience) t = 1;

  stage?.setScrollProgress(t);

  const idx =
    t < 0
      ? -1
      : Math.round(Math.min(1, Math.max(0, t)) * (CHAPTERS.length - 1));
  if (idx !== activeIdx) {
    activeIdx = idx;
    setChapterUI(idx, idx >= 0 ? CHAPTERS[idx] : null);
  }
}

if (useWebGL) {
  void import("./three/stage.js")
    .then(({ createStage }) => {
      stage = createStage(canvas, {
        reduceMotion,
        isMobile,
        onChapter() {
          /* HUD is scroll-driven in updateScrollDriver */
        },
      });
      if (finePointer) {
        window.addEventListener(
          "pointermove",
          (e) => {
            const nx = (e.clientX / window.innerWidth) * 2 - 1;
            const ny = -((e.clientY / window.innerHeight) * 2 - 1);
            stage?.setMouse(nx, ny);
          },
          { passive: true }
        );
      }
      updateScrollDriver();
    })
    .catch(() => {
      document.documentElement.classList.remove("has-webgl");
      document.documentElement.classList.add("no-webgl");
      setChapterUI(0, CHAPTERS[0]);
      activeIdx = 0;
    });
} else {
  // Show CSS device fallback with first chapter
  setChapterUI(0, CHAPTERS[0]);
  activeIdx = 0;
}

syncWalkthroughHeight();
updateScrollDriver();

let ticking = false;
window.addEventListener(
  "scroll",
  () => {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        updateScrollDriver();
      });
    }
  },
  { passive: true }
);
window.addEventListener(
  "resize",
  () => {
    syncWalkthroughHeight();
    updateScrollDriver();
    stage?.resize();
  },
  { passive: true }
);

window.addEventListener("keydown", (e) => {
  if (
    e.target.tagName === "INPUT" ||
    e.target.tagName === "SELECT" ||
    e.target.tagName === "TEXTAREA"
  )
    return;
  if (!walkthrough) return;
  const rect = walkthrough.getBoundingClientRect();
  if (rect.top > 140 || rect.bottom < window.innerHeight * 0.35) return;
  if (e.key === "ArrowRight")
    scrollToChapter(Math.min(CHAPTERS.length - 1, Math.max(0, activeIdx) + 1));
  if (e.key === "ArrowLeft")
    scrollToChapter(Math.max(0, (activeIdx < 0 ? 0 : activeIdx) - 1));
});

/* Pulse canvas for simulator */
const pulseCanvas = document.getElementById("pulse-canvas");
const pulses = [];
const MAX_PULSES = 30;
if (pulseCanvas) {
  const ctx = pulseCanvas.getContext("2d");
  const resizePulse = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    pulseCanvas.width = Math.round(window.innerWidth * dpr);
    pulseCanvas.height = Math.round(window.innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resizePulse();
  window.addEventListener("resize", resizePulse, { passive: true });

  let last = performance.now();
  const tick = (now) => {
    requestAnimationFrame(tick);
    if (document.hidden || (!pulses.length && reduceMotion)) {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      return;
    }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    ctx.globalCompositeOperation = "lighter";
    for (let i = pulses.length - 1; i >= 0; i--) {
      const p = pulses[i];
      p.t += dt * p.speed;
      if (p.t > 1) {
        pulses.splice(i, 1);
        continue;
      }
      if (p.t < 0) continue;
      const inv = 1 - p.t;
      const x = inv * inv * p.x0 + 2 * inv * p.t * p.cx + p.t * p.t * p.x1;
      const y = inv * inv * p.y0 + 2 * inv * p.t * p.cy + p.t * p.t * p.y1;
      const g = ctx.createRadialGradient(x, y, 0, x, y, 22);
      g.addColorStop(0, "rgba(247,230,196,0.95)");
      g.addColorStop(1, "rgba(201,162,39,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, 22, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";
  };
  requestAnimationFrame(tick);

  initSimulator({
    onPulse(fromEl, toEl) {
      stage?.triggerShockwave({ x: 0.6 + Math.random() * 0.5, z: 0.2 });
      if (reduceMotion || !fromEl || !toEl) return;
      const a = fromEl.getBoundingClientRect();
      const b = toEl.getBoundingClientRect();
      for (let k = 0; k < 5; k++) {
        if (pulses.length >= MAX_PULSES) pulses.shift();
        pulses.push({
          x0: a.left + a.width * 0.5,
          y0: a.top + a.height * 0.5,
          x1: b.left + Math.min(b.width * 0.35, 160),
          y1: b.top + 60 + k * 8,
          cx: (a.left + b.left) * 0.5,
          cy: Math.min(a.top, b.top) - 90 - k * 20,
          t: -k * 0.07,
          speed: 1.55 + k * 0.08,
        });
      }
    },
  });
} else {
  initSimulator({
    onPulse() {
      stage?.triggerShockwave({ x: 0.8, z: 0.3 });
    },
  });
}

/* MacBook un-tilt for simulator */
(() => {
  const wrap = document.getElementById("macbook-wrap");
  if (!wrap || reduceMotion) return;
  let tick = false;
  const update = () => {
    tick = false;
    const rect = wrap.getBoundingClientRect();
    const vh = window.innerHeight || 800;
    const progress = Math.min(1, Math.max(0, (vh - rect.top) / (vh * 0.68)));
    const eased = 1 - Math.pow(1 - progress, 3);
    const tilt = ((1 - eased) * 13).toFixed(2);
    const scale = (0.94 + eased * 0.06).toFixed(3);
    wrap.style.transform = `perspective(1700px) rotateX(${tilt}deg) scale(${scale})`;
  };
  window.addEventListener(
    "scroll",
    () => {
      if (!tick) {
        tick = true;
        requestAnimationFrame(update);
      }
    },
    { passive: true }
  );
  update();
})();
