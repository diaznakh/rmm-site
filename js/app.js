(() => {
  const walkthrough = document.getElementById("walkthrough");
  const pin = document.getElementById("walkthrough-pin");
  const stage = document.getElementById("stage-3d");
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

  function updateFromScroll() {
    ticking = false;

    const rect = walkthrough.getBoundingClientRect();
    const scrollable = Math.max(1, walkthrough.offsetHeight - pin.offsetHeight);
    const raw = clamp01((68 - rect.top) / scrollable);
    const floatIdx = raw * (total - 1);
    const nearest = Math.round(floatIdx);

    activateChapter(nearest);

    if (progressFill) {
      const fill = (1 / total) + raw * (1 - 1 / total);
      progressFill.style.transform = `scaleX(${fill.toFixed(4)})`;
    }

    // Smooth continuous vertical parallax drift + subtle mobile yaw & glass sheen
    if (!reduceMotion) {
      const localPhase = floatIdx - Math.round(floatIdx);
      const drift = (-localPhase * (desktopMQ.matches ? 18 : 12)).toFixed(2);
      stage.style.setProperty("--drift-y", `${drift}px`);
      const sheen = (Math.sin(floatIdx * Math.PI * 0.5) * 14).toFixed(2);
      stage.style.setProperty("--sheen-x", `${sheen}%`);
      if (!desktopMQ.matches) {
        const yaw = (Math.sin(floatIdx * Math.PI * 0.5) * 4.5).toFixed(2);
        stage.style.setProperty("--scroll-yaw", `${yaw}deg`);
      }
    }

    // Only the nearest chapter is visible — zero double-exposed overlapping text
    for (let i = 0; i < total; i += 1) {
      const ch = chapters[i];
      const isCurrent = i === nearest;
      ch.style.opacity = isCurrent ? "1" : "0";
      ch.style.transform = isCurrent
        ? "translate3d(0, 0, 0)"
        : `translate3d(0, ${i > nearest ? 16 : -16}px, 0)`;
    }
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
      stage.style.setProperty("--tilt-y", `${(nx * 7).toFixed(2)}deg`);
      stage.style.setProperty("--tilt-x", `${(-ny * 5).toFixed(2)}deg`);
      stage.style.setProperty("--sheen-x", `${(nx * 22).toFixed(2)}%`);
    });
    pin.addEventListener("pointerleave", () => {
      stage.style.setProperty("--tilt-y", "0deg");
      stage.style.setProperty("--tilt-x", "0deg");
      stage.style.setProperty("--sheen-x", "0%");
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
