(() => {
  const walkthrough = document.getElementById("walkthrough");
  const pin = document.getElementById("walkthrough-pin");
  const stage = document.getElementById("stage-3d");
  const ghostEl = document.getElementById("stage-ghost");
  const manifesto = document.getElementById("manifesto-copy");
  const counterEl = document.getElementById("stage-counter");
  const labelEl = document.getElementById("stage-label");
  const progressFill = document.getElementById("progress-fill");
  const dotsWrap = document.getElementById("stage-dots");
  const chapters = Array.from(document.querySelectorAll(".chapter"));
  const anchors = Array.from(document.querySelectorAll("[data-anchor-index]"));
  const phoneMedia = Array.from(document.querySelectorAll("[data-phone]"));
  const tabletMedia = Array.from(document.querySelectorAll("[data-tablet]"));

  if (!walkthrough || !pin || !stage || chapters.length === 0) return;

  const total = chapters.length;
  const desktopMQ = window.matchMedia("(min-width: 960px)");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  let activeIndex = -1;
  let ticking = false;
  let smoothRaw = 0;
  let rawReady = false;
  let tiltX = 0;
  let tiltY = 0;
  let targetTiltX = 0;
  let targetTiltY = 0;

  // Build quick-jump progress buttons
  const dots = chapters.map((ch, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "stage-dot";
    btn.setAttribute("role", "tab");
    btn.setAttribute("aria-label", `${String(idx + 1).padStart(2, "0")} ${ch.dataset.label || ""}`);
    btn.addEventListener("click", () => scrollToChapter(idx));
    dotsWrap?.appendChild(btn);
    return btn;
  });

  function scrollToChapter(index) {
    const rect = walkthrough.getBoundingClientRect();
    const startY = window.scrollY + rect.top - 68;
    const scrollable = Math.max(1, walkthrough.offsetHeight - pin.offsetHeight);
    const targetY = startY + (index / (total - 1)) * scrollable;
    window.scrollTo({ top: targetY, behavior: reduceMotion ? "auto" : "smooth" });
  }

  function syncDesktopGeometry() {
    const stepPx = desktopMQ.matches
      ? Math.max(460, Math.round(window.innerHeight * 0.72))
      : Math.max(320, Math.round(window.innerHeight * 0.54));
    const totalHeight = pin.offsetHeight + stepPx * (total - 1);
    walkthrough.style.height = `${totalHeight}px`;

    const scrollable = Math.max(1, totalHeight - pin.offsetHeight);
    for (const anchor of anchors) {
      const idx = Number(anchor.dataset.anchorIndex || 0);
      anchor.style.top = `${Math.round((idx / (total - 1)) * scrollable)}px`;
    }
  }

  function activateChapter(index) {
    if (index === activeIndex || index < 0 || index >= total) return;
    activeIndex = index;

    const ch = chapters[index];
    const phoneKey = ch.dataset.phone;
    const tabletKey = ch.dataset.tablet;
    const layout = ch.dataset.layout || "stage-right";
    const tone = ch.dataset.tone || "cream";

    walkthrough.dataset.tone = tone;
    pin.dataset.tone = tone;
    pin.dataset.layout = layout;
    stage.dataset.layout = layout;

    for (const el of phoneMedia) {
      el.classList.toggle("is-active", el.dataset.phone === phoneKey);
    }
    for (const el of tabletMedia) {
      el.classList.toggle("is-active", el.dataset.tablet === tabletKey);
    }
    for (let i = 0; i < total; i += 1) {
      chapters[i].classList.toggle("is-active", i === index);
      dots[i].classList.toggle("is-active", i === index);
      dots[i].setAttribute("aria-selected", i === index ? "true" : "false");
    }

    if (counterEl) {
      counterEl.textContent = `${String(index + 1).padStart(2, "0")} / ${String(total).padStart(2, "0")}`;
    }
    if (labelEl) {
      labelEl.textContent = ch.dataset.label || "";
    }
  }

  function clamp01(v) {
    return Math.min(1, Math.max(0, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function updateFromScroll() {
    ticking = false;

    const rect = walkthrough.getBoundingClientRect();
    const scrollable = Math.max(1, walkthrough.offsetHeight - pin.offsetHeight);
    const targetRaw = clamp01((68 - rect.top) / scrollable);
    if (!rawReady || reduceMotion) {
      smoothRaw = targetRaw;
      rawReady = true;
    } else {
      smoothRaw = lerp(smoothRaw, targetRaw, 0.18);
      if (Math.abs(smoothRaw - targetRaw) < 0.0004) smoothRaw = targetRaw;
    }

    if (!reduceMotion) {
      tiltX = lerp(tiltX, targetTiltX, 0.16);
      tiltY = lerp(tiltY, targetTiltY, 0.16);
      stage.style.setProperty("--tilt-x", `${tiltX.toFixed(2)}deg`);
      stage.style.setProperty("--tilt-y", `${tiltY.toFixed(2)}deg`);
    }

    const raw = smoothRaw;
    const floatIdx = raw * (total - 1);
    const nearest = Math.round(floatIdx);
    const phase = floatIdx - nearest;

    activateChapter(nearest);

    if (progressFill) {
      const fill = (1 / total) + raw * (1 - 1 / total);
      progressFill.style.transform = `scaleX(${fill.toFixed(4)})`;
    }

    if (ghostEl) {
      ghostEl.textContent = String(nearest + 1).padStart(2, "0");
    }

    if (!reduceMotion) {
      const drift = (-phase * (desktopMQ.matches ? 42 : 22)).toFixed(2);
      const lift = (Math.sin(phase * Math.PI) * (desktopMQ.matches ? -28 : -14)).toFixed(2);
      const spin = (phase * (desktopMQ.matches ? 16 : 8)).toFixed(2);
      const punch = ((1 - Math.min(1, Math.abs(phase) * 2.2)) * 0.055).toFixed(4);
      const ghostScale = (1 + Math.abs(phase) * 0.18).toFixed(3);
      stage.style.setProperty("--drift-y", `${drift}px`);
      stage.style.setProperty("--lift", `${lift}px`);
      stage.style.setProperty("--spin", `${spin}deg`);
      stage.style.setProperty("--punch", punch);
      pin.style.setProperty("--ghost-s", ghostScale);
      pin.style.setProperty("--copy-shift", `${(-phase * 26).toFixed(2)}px`);
      const sheen = ((phase * 36) + tiltY * 1.4).toFixed(2);
      stage.style.setProperty("--sheen-x", `${sheen}%`);
      if (!desktopMQ.matches) {
        stage.style.setProperty("--scroll-yaw", `${(phase * 10).toFixed(2)}deg`);
      }
    }

    for (let i = 0; i < total; i += 1) {
      const ch = chapters[i];
      const dist = Math.abs(floatIdx - i);
      const visible = dist < 0.72;
      const opacity = visible ? Math.max(0, 1 - dist / 0.72) : 0;
      ch.style.opacity = opacity.toFixed(3);
      ch.style.transform = `translate3d(0, ${((i - floatIdx) * 28).toFixed(2)}px, 0)`;
      ch.style.filter = reduceMotion || !visible ? "none" : `blur(${(dist * 8).toFixed(2)}px)`;
    }

    lightManifesto();

    const settling =
      Math.abs(smoothRaw - targetRaw) > 0.0004 ||
      (!reduceMotion && (Math.abs(tiltX - targetTiltX) > 0.02 || Math.abs(tiltY - targetTiltY) > 0.02));
    if (settling) requestUpdate();
  }

  function lightManifesto() {
    if (!manifesto) return;
    const words = manifesto.querySelectorAll(".mw");
    if (!words.length) return;
    if (reduceMotion) {
      words.forEach((word) => word.classList.add("is-lit"));
      return;
    }
    const rect = manifesto.getBoundingClientRect();
    const start = window.innerHeight * 0.82;
    const end = window.innerHeight * 0.28;
    const progress = clamp01((start - rect.top) / Math.max(1, start - end));
    const lit = Math.round(progress * words.length);
    words.forEach((word, idx) => word.classList.toggle("is-lit", idx < lit));
  }

  function requestUpdate() {
    if (!ticking) {
      ticking = true;
      window.requestAnimationFrame(updateFromScroll);
    }
  }

  // Smooth anchor clicks for #kitchen and #owner nav links
  document.querySelectorAll('a[href="#kitchen"], a[href="#owner"]').forEach((link) => {
    link.addEventListener("click", (e) => {
      const targetIdx = link.getAttribute("href") === "#kitchen" ? 6 : 9;
      e.preventDefault();
      scrollToChapter(targetIdx);
    });
  });

  window.addEventListener("scroll", requestUpdate, { passive: true });
  window.addEventListener(
    "resize",
    () => {
      syncDesktopGeometry();
      requestUpdate();
    },
    { passive: true },
  );
  desktopMQ.addEventListener("change", () => {
    syncDesktopGeometry();
    requestUpdate();
  });

  if (manifesto) {
    const words = manifesto.textContent.trim().split(/\s+/);
    manifesto.textContent = "";
    words.forEach((word) => {
      const span = document.createElement("span");
      span.className = "mw";
      span.textContent = word;
      manifesto.appendChild(span);
    });
  }

  syncDesktopGeometry();
  activateChapter(0);
  updateFromScroll();

  // Subtle pointer 3D parallax & glass sheen on desktop
  if (!reduceMotion && finePointer) {
    pin.addEventListener("pointermove", (e) => {
      if (!desktopMQ.matches) return;
      const rect = pin.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width - 0.5;
      const ny = (e.clientY - rect.top) / rect.height - 0.5;
      targetTiltY = nx * 16;
      targetTiltX = -ny * 11;
      requestUpdate();
    });
    pin.addEventListener("pointerleave", () => {
      targetTiltX = 0;
      targetTiltY = 0;
      requestUpdate();
    });

    // Brass key tag tilt + glare sheen
    const keyTag = document.querySelector(".key-tag");
    if (keyTag) {
      keyTag.addEventListener("pointermove", (e) => {
        const rect = keyTag.getBoundingClientRect();
        const px = (e.clientX - rect.left) / rect.width;
        const py = (e.clientY - rect.top) / rect.height;
        keyTag.style.setProperty("--tag-ry", `${((px - 0.5) * 20).toFixed(2)}deg`);
        keyTag.style.setProperty("--tag-rx", `${((0.5 - py) * 16).toFixed(2)}deg`);
        keyTag.style.setProperty("--gx", `${(px * 100).toFixed(1)}%`);
        keyTag.style.setProperty("--gy", `${(py * 100).toFixed(1)}%`);
        keyTag.style.setProperty("--glare-op", "1");
      });
      keyTag.addEventListener("pointerleave", () => {
        keyTag.style.setProperty("--tag-ry", "0deg");
        keyTag.style.setProperty("--tag-rx", "0deg");
        keyTag.style.setProperty("--glare-op", "0");
      });
    }

    // Subtle magnet pull on Zafran CTA buttons
    document.querySelectorAll(".btn-zafran").forEach((btn) => {
      btn.addEventListener("pointermove", (e) => {
        const rect = btn.getBoundingClientRect();
        const dx = ((e.clientX - rect.left) / rect.width - 0.5) * 8;
        const dy = ((e.clientY - rect.top) / rect.height - 0.5) * 6;
        btn.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
      });
      btn.addEventListener("pointerleave", () => {
        btn.style.transform = "";
      });
    });
  }

  // Staggered Fade Content reveal for platform items and demo form
  const revealTargets = [
    ...Array.from(document.querySelectorAll(".infra-item")),
    document.querySelector(".form-card"),
  ].filter(Boolean);

  if (!reduceMotion && "IntersectionObserver" in window && revealTargets.length > 0) {
    revealTargets.forEach((el, idx) => {
      el.classList.add("reveal");
      el.style.setProperty("--reveal-delay", `${Math.min(idx, 5) * 55}ms`);
    });
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            io.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.18 },
    );
    revealTargets.forEach((el) => io.observe(el));
  }

  // Request a demo form
  const form = document.getElementById("demo-form");
  const doneBox = document.getElementById("form-done");
  const doneSummary = document.getElementById("done-summary");
  const errorEl = document.getElementById("form-error");
  const copyBtn = document.getElementById("copy-request");
  const resetBtn = document.getElementById("reset-form");
  let lastSummary = "";

  form?.addEventListener("submit", (e) => {
    e.preventDefault();
    const data = new FormData(form);
    const name = String(data.get("name") || "").trim();
    const business = String(data.get("business") || "").trim();
    const type = String(data.get("type") || "Café");
    const phone = String(data.get("phone") || "").trim();
    const consent = data.get("consent") === "on";

    if (!name || !business || !phone) {
      if (errorEl) {
        errorEl.textContent = "Please enter your name, business name, and phone or WhatsApp number.";
        errorEl.hidden = false;
      }
      return;
    }

    if (!consent) {
      if (errorEl) {
        errorEl.textContent = "Please tick the consent box to submit your demo request.";
        errorEl.hidden = false;
      }
      return;
    }

    if (errorEl) errorEl.hidden = true;
    lastSummary = `Name: ${name}\nBusiness: ${business}\nType: ${type}\nPhone/WhatsApp: ${phone}`;
    if (doneSummary) doneSummary.textContent = lastSummary;
    form.hidden = true;
    if (doneBox) doneBox.hidden = false;
  });

  copyBtn?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(lastSummary);
      copyBtn.textContent = "Copied";
      window.setTimeout(() => {
        copyBtn.textContent = "Copy details";
      }, 1800);
    } catch {
      copyBtn.textContent = "Copy failed";
    }
  });

  resetBtn?.addEventListener("click", () => {
    form?.reset();
    if (doneBox) doneBox.hidden = true;
    if (form) form.hidden = false;
  });
})();
