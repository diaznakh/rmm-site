import {
  FRAME_COUNT,
  frameUrl,
  frameFromProgress,
  HERO_FRAME_END,
  chapterForFrame,
} from "./chapters.js";

/**
 * Cinema-grade scroll-scrubbed 2D canvas.
 * Progressive preload · exp damping · cover draw · idle skip · mouse parallax.
 */
export function createScrubber(canvas, options = {}) {
  const reduceMotion = options.reduceMotion ?? false;
  const wrapper = options.wrapper || canvas.parentElement;
  const onFrame = options.onFrame ?? (() => {});

  const ctx = canvas.getContext("2d", { alpha: false });
  const frames = new Array(FRAME_COUNT).fill(null);
  const loading = new Set();

  let width = 1;
  let height = 1;
  let dpr = 1;
  let targetProgress = 0;
  let smoothProgress = 0;
  let drawnFrame = -1;
  let targetFrame = 0;
  let mouse = { x: 0, y: 0 };
  let smoothMouse = { x: 0, y: 0 };
  let running = false;
  let idle = false;
  let visible = true;
  let raf = 0;
  let lastTs = performance.now();
  let disposed = false;
  let settled = false;
  let lastChapterIdx = -2;

  function loadFrame(i) {
    if (i < 0 || i >= FRAME_COUNT) return Promise.resolve(null);
    if (frames[i]) return Promise.resolve(frames[i]);
    if (loading.has(i)) {
      return new Promise((resolve) => {
        const check = () => {
          if (frames[i] || disposed) resolve(frames[i]);
          else requestAnimationFrame(check);
        };
        check();
      });
    }
    loading.add(i);
    return new Promise((resolve) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => {
        frames[i] = img;
        loading.delete(i);
        resolve(img);
      };
      img.onerror = () => {
        loading.delete(i);
        resolve(null);
      };
      img.src = frameUrl(i);
    });
  }

  function nearestLoaded(i) {
    if (frames[i]) return i;
    for (let d = 1; d < FRAME_COUNT; d++) {
      if (i - d >= 0 && frames[i - d]) return i - d;
      if (i + d < FRAME_COUNT && frames[i + d]) return i + d;
    }
    return -1;
  }

  /** Progressive: frame 0 → every 8th keyframe → rest in batches */
  async function preload() {
    await loadFrame(0);
    drawnFrame = -1; // force redraw of hero
    const keys = [];
    for (let i = 0; i < FRAME_COUNT; i += 8) keys.push(i);
    if (!keys.includes(FRAME_COUNT - 1)) keys.push(FRAME_COUNT - 1);
    await Promise.all(keys.map((i) => loadFrame(i)));

    const remaining = [];
    for (let i = 0; i < FRAME_COUNT; i++) {
      if (!frames[i]) remaining.push(i);
    }
    const BATCH = 12;
    for (let b = 0; b < remaining.length; b += BATCH) {
      if (disposed) return;
      await Promise.all(remaining.slice(b, b + BATCH).map((i) => loadFrame(i)));
      // Yield so scroll stays responsive
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  function resize() {
    const parent = wrapper || canvas.parentElement || canvas;
    width = parent.clientWidth || window.innerWidth;
    height = parent.clientHeight || window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawnFrame = -1;
    settled = false;
  }

  function drawCover(img) {
    if (!img || !img.naturalWidth) return;
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    const scale = Math.max(width / iw, height / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    const dx = (width - dw) * 0.5;
    const dy = (height - dh) * 0.5;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, dx, dy, dw, dh);
  }

  function applyParallax() {
    if (!wrapper || reduceMotion) {
      if (wrapper) wrapper.style.transform = "";
      return;
    }
    const px = smoothMouse.x * 10;
    const py = smoothMouse.y * -8;
    wrapper.style.transform = `translate3d(${px.toFixed(2)}px, ${py.toFixed(2)}px, 0) scale(1.03)`;
  }

  function paint(frameIndex) {
    const nearest = nearestLoaded(frameIndex);
    if (nearest < 0) return false;
    if (nearest === drawnFrame && settled) return true;
    drawCover(frames[nearest]);
    drawnFrame = nearest;
    return true;
  }

  function tick(now) {
    if (!running || disposed) return;
    raf = requestAnimationFrame(tick);
    if (!visible || idle) return;

    const dt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;

    if (reduceMotion) {
      smoothProgress = targetProgress;
      smoothMouse.x = 0;
      smoothMouse.y = 0;
    } else {
      smoothProgress +=
        (targetProgress - smoothProgress) * (1 - Math.exp(-dt * 8));
      smoothMouse.x += (mouse.x - smoothMouse.x) * (1 - Math.exp(-dt * 5));
      smoothMouse.y += (mouse.y - smoothMouse.y) * (1 - Math.exp(-dt * 5));
    }

    targetFrame = frameFromProgress(smoothProgress);
    const frameInt = Math.round(targetFrame);

    const progressSettled =
      Math.abs(targetProgress - smoothProgress) < 0.0004;
    const mouseSettled =
      Math.abs(mouse.x - smoothMouse.x) < 0.002 &&
      Math.abs(mouse.y - smoothMouse.y) < 0.002;
    const frameChanged = frameInt !== drawnFrame;

    if (frameChanged || !progressSettled || !mouseSettled || !settled) {
      paint(frameInt);
      applyParallax();
      settled = progressSettled && mouseSettled && !frameChanged;
      // Prefetch around playhead
      void loadFrame(frameInt + 1);
      void loadFrame(frameInt + 2);
      void loadFrame(Math.max(0, frameInt - 1));
    }

    const ch = frameInt <= HERO_FRAME_END ? null : chapterForFrame(frameInt);
    const chIdx = ch ? ch.index : -1;
    if (chIdx !== lastChapterIdx) {
      lastChapterIdx = chIdx;
      onFrame(frameInt, smoothProgress);
    }
  }

  function start() {
    if (running || disposed) return;
    running = true;
    lastTs = performance.now();
    settled = false;
    raf = requestAnimationFrame(tick);
  }

  function stop() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  const onResize = () => {
    resize();
    paint(Math.round(targetFrame));
  };
  window.addEventListener("resize", onResize, { passive: true });

  const onVis = () => {
    visible = !document.hidden;
    if (visible && !idle && !running) start();
    lastTs = performance.now();
    settled = false;
  };
  document.addEventListener("visibilitychange", onVis);

  resize();
  void preload().then(() => {
    settled = false;
    paint(Math.round(targetFrame));
  });
  start();

  return {
    resize,
    start,
    stop,
    setProgress(t) {
      targetProgress = Math.max(0, Math.min(1, t));
      settled = false;
      if (reduceMotion) {
        smoothProgress = targetProgress;
        targetFrame = frameFromProgress(smoothProgress);
        paint(Math.round(targetFrame));
        onFrame(Math.round(targetFrame), smoothProgress);
      }
    },
    setMouse(nx, ny) {
      mouse.x = nx;
      mouse.y = ny;
      settled = false;
    },
    setIdle(v) {
      const was = idle;
      idle = v;
      if (v) stop();
      else if (was && visible && !disposed) start();
    },
    getFrame: () => Math.round(targetFrame),
    dispose() {
      disposed = true;
      stop();
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVis);
    },
  };
}
