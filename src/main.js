import "./styles/main.css";
import { CHAPTERS, chapterForFrame, HERO_FRAME_END, FRAME_COUNT } from "./cinema/chapters.js";
import { createScrubber } from "./cinema/scrubber.js";
import { initSimulator } from "./ui/simulator.js";
import { initNav, initDemoForm, initReveals } from "./ui/nav.js";

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const isMobile = window.matchMedia("(max-width: 820px)").matches;
const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

initNav();
initDemoForm();
initReveals();

let lenis = null;
async function initLenis() {
  if (reduceMotion || isMobile) return;
  const { default: Lenis } = await import("lenis");
  lenis = new Lenis({
    duration: 1.05,
    smoothWheel: true,
    touchMultiplier: 1.35,
  });
  function raf(time) {
    lenis.raf(time);
    requestAnimationFrame(raf);
  }
  requestAnimationFrame(raf);
  window.__rmmLenis = lenis;
}
void initLenis().catch(() => {});

const canvas = document.getElementById("cinema-stage");
const canvasWrap = document.getElementById("cinema-wrap");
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
const heroHud = document.getElementById("hero-hud");
const deviceFrame = document.getElementById("device-frame");
const deviceScreen = document.getElementById("device-screen");

let scrubber = null;
let activeIdx = -2;

function setChapterUI(idx, ch) {
  if (idx < 0 || !ch) {
    experience?.setAttribute("data-mode", "hero");
    chapterCopy?.classList.remove("is-active");
    heroHud?.classList.add("is-active");
    deviceFrame?.classList.remove("is-active");
    if (phaseBadge) phaseBadge.textContent = "PHASE 00";
    if (stageCounter) stageCounter.textContent = "00 / 08";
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

  if (deviceFrame && deviceScreen) {
    const nextSrc = `/assets/screens/${ch.screen}`;
    const changed = deviceScreen.getAttribute("src") !== nextSrc;
    deviceFrame.dataset.device = ch.device;
    deviceFrame.classList.add("is-active");
    if (changed) {
      deviceFrame.classList.remove("is-enter");
      // retrigger entrance
      void deviceFrame.offsetWidth;
      deviceScreen.src = nextSrc;
      deviceScreen.alt = ch.label;
      deviceFrame.classList.add("is-enter");
    }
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
  const top = startY + (idx / Math.max(1, CHAPTERS.length - 1)) * scrollable;
  if (lenis) lenis.scrollTo(top, { duration: reduceMotion ? 0 : 1.0 });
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
    isMobile ? 380 : 480,
    Math.round(window.innerHeight * (isMobile ? 0.65 : 0.85))
  );
  walkthrough.style.height = `${window.innerHeight + step * (CHAPTERS.length - 1)}px`;
}

function updateScrollDriver() {
  if (!experience || !walkthrough) return;
  const wtRect = walkthrough.getBoundingClientRect();
  const vh = window.innerHeight;
  const expBottom = experience.getBoundingClientRect().bottom;
  const past = expBottom < vh * 0.55;

  scrubber?.setIdle(past || document.hidden);
  experience?.classList.toggle("cinema-paused", past);

  /*
   * Progress 0 → 1 across hero hold + walkthrough scrub.
   * Before walkthrough pins: ease through hero frames (0..HERO_FRAME_END).
   * Once walkthrough is sticky-pinned: map remaining frames across chapters.
   */
  let t = 0;
  if (wtRect.top <= 72) {
    const scrollable = Math.max(1, walkthrough.offsetHeight - vh);
    const wtT = Math.min(1, Math.max(0, (72 - wtRect.top) / scrollable));
    // Walkthrough owns frames after hero end
    const heroShare = (HERO_FRAME_END + 1) / FRAME_COUNT;
    t = heroShare + wtT * (1 - heroShare);
  } else {
    // Approaching walkthrough — blend hero frames
    const approach = Math.min(
      1,
      Math.max(0, (vh * 0.65 - (wtRect.top - vh * 0.35)) / (vh * 0.65))
    );
    t = approach * ((HERO_FRAME_END + 1) / FRAME_COUNT);
  }

  if (past) t = 1;
  scrubber?.setProgress(t);

  // Drive HUD from target frame estimate
  const approxFrame = Math.round(t * (FRAME_COUNT - 1));
  const ch = chapterForFrame(approxFrame);
  const idx = ch ? ch.index : -1;
  if (idx !== activeIdx) {
    activeIdx = idx;
    setChapterUI(idx, ch);
  }
}

if (canvas) {
  scrubber = createScrubber(canvas, {
    reduceMotion,
    wrapper: canvasWrap,
    onFrame(frameIndex) {
      const ch = chapterForFrame(frameIndex);
      const idx = ch ? ch.index : -1;
      if (idx !== activeIdx) {
        activeIdx = idx;
        setChapterUI(idx, ch);
      }
    },
  });

  if (finePointer && !reduceMotion) {
    window.addEventListener(
      "pointermove",
      (e) => {
        const nx = (e.clientX / window.innerWidth) * 2 - 1;
        const ny = -((e.clientY / window.innerHeight) * 2 - 1);
        scrubber?.setMouse(nx, ny);
      },
      { passive: true }
    );
  }

  setChapterUI(-1, null);
  updateScrollDriver();
} else {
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
    scrubber?.resize();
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

/* Simulator pulse canvas (2D HUD only) */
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
    if (!pulses.length) return;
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
  initSimulator();
}

/* MacBook un-tilt for simulator */
(() => {
  const shell = document.querySelector(".macbook-shell");
  if (!shell || reduceMotion) return;
  const io = new IntersectionObserver(
    ([entry]) => {
      shell.classList.toggle("is-flat", entry.isIntersecting && entry.intersectionRatio > 0.45);
    },
    { threshold: [0.45, 0.6] }
  );
  io.observe(shell);
})();
