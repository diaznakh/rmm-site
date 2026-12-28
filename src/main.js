import "./styles/main.css";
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
    duration: 1.15,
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

const canvas = document.getElementById("webgl-canvas");
const loader = document.getElementById("loader");
const loaderFill = document.getElementById("loader-fill");
const loaderPct = document.getElementById("loader-pct");
const editorials = [...document.querySelectorAll(".editorial")];
const railDots = [...document.querySelectorAll(".stage-rail-dot")];

let showcase = null;
let activeEditorial = 0;

function setLoaderProgress(p) {
  const pct = Math.round(Math.min(1, Math.max(0, p)) * 100);
  if (loaderFill) loaderFill.style.width = `${pct}%`;
  if (loaderPct) loaderPct.textContent = String(pct);
}

function hideLoader() {
  if (!loader) return;
  loader.classList.add("is-done");
  window.setTimeout(() => {
    loader.setAttribute("hidden", "");
  }, 700);
}

function storyProgress() {
  const story = document.getElementById("story");
  if (!story) return 0;
  const rect = story.getBoundingClientRect();
  const scrollable = Math.max(1, story.offsetHeight - window.innerHeight);
  // When story top is at viewport top, p=0; when fully scrolled, p=1
  const scrolled = Math.min(scrollable, Math.max(0, -rect.top));
  return scrolled / scrollable;
}

function sectionVisibility(p, p0, p1) {
  const fade = 0.04;
  if (p < p0 - fade || p > p1 + fade) return 0;
  if (p < p0) return Math.min(1, Math.max(0, 1 - (p0 - p) / fade));
  if (p > p1) return Math.min(1, Math.max(0, 1 - (p - p1) / fade));
  return 1;
}

function updateEditorials(p) {
  let best = 0;
  let bestScore = -1;
  editorials.forEach((el, i) => {
    const p0 = Number(el.dataset.p0 || 0);
    const p1 = Number(el.dataset.p1 || 1);
    const visibility = sectionVisibility(p, p0, p1);
    const active = visibility > 0.42;
    el.classList.toggle("is-active", active);
    el.style.setProperty("--reveal", String(visibility));
    el.style.opacity = String(visibility);
    el.style.visibility = visibility < 0.02 ? "hidden" : "visible";
    el.style.transform = `translate3d(0, ${(1 - visibility) * 22}px, 0)`;
    if (visibility > bestScore) {
      bestScore = visibility;
      best = i;
    }
  });
  if (best !== activeEditorial) {
    activeEditorial = best;
    railDots.forEach((d, i) => {
      d.classList.toggle("is-active", i === best);
    });
  }
}

function updateScrollDriver() {
  const p = storyProgress();
  showcase?.setProgress(p);
  updateEditorials(p);
}

if (canvas) {
  void import("./three/showcase.js")
    .then(({ createShowcase }) => {
      showcase = createShowcase(canvas, {
        reduceMotion,
        onProgress: setLoaderProgress,
        onReady: () => {
          setLoaderProgress(1);
          hideLoader();
          updateScrollDriver();
        },
        onError: () => {
          setLoaderProgress(1);
          hideLoader();
          document.body.classList.add("no-webgl");
        },
      });

      if (finePointer && !reduceMotion) {
        window.addEventListener(
          "pointermove",
          (e) => {
            const nx = (e.clientX / window.innerWidth) * 2 - 1;
            const ny = -((e.clientY / window.innerHeight) * 2 - 1);
            showcase?.setMouse(nx, ny);
          },
          { passive: true }
        );
      }
      updateScrollDriver();
    })
    .catch((err) => {
      console.error(err);
      setLoaderProgress(1);
      hideLoader();
      document.body.classList.add("no-webgl");
    });
} else {
  hideLoader();
}

railDots.forEach((dot) => {
  dot.addEventListener("click", () => {
    const jump = Number(dot.dataset.jump || 0);
    const story = document.getElementById("story");
    if (!story) return;
    const scrollable = Math.max(1, story.offsetHeight - window.innerHeight);
    const top = story.offsetTop + jump * scrollable;
    if (lenis) lenis.scrollTo(top, { duration: reduceMotion ? 0 : 1.1 });
    else window.scrollTo({ top, behavior: reduceMotion ? "auto" : "smooth" });
  });
});

function frameDriver() {
  updateScrollDriver();
  requestAnimationFrame(frameDriver);
}
requestAnimationFrame(frameDriver);

window.addEventListener(
  "resize",
  () => {
    showcase?.resize();
    updateScrollDriver();
  },
  { passive: true }
);
