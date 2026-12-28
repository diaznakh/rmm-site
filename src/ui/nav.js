export function initNav() {
  const menuBtn = document.getElementById("menu-toggle");
  const drawer = document.getElementById("mobile-drawer");
  if (menuBtn && drawer) {
    const setOpen = (open) => {
      drawer.classList.toggle("open", open);
      drawer.setAttribute("aria-hidden", open ? "false" : "true");
      menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
      document.body.style.overflow = open ? "hidden" : "";
    };
    menuBtn.addEventListener("click", () =>
      setOpen(!drawer.classList.contains("open"))
    );
    drawer.querySelectorAll("a").forEach((a) =>
      a.addEventListener("click", () => setOpen(false))
    );
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") setOpen(false);
    });
    window.addEventListener(
      "resize",
      () => {
        if (window.innerWidth > 900) setOpen(false);
      },
      { passive: true }
    );
  }

  const header = document.getElementById("site-header");
  const progress = document.getElementById("scroll-progress");
  const onScroll = () => {
    const maxS = Math.max(
      1,
      document.documentElement.scrollHeight - window.innerHeight
    );
    if (progress) {
      progress.style.width = `${Math.min(1, window.scrollY / maxS) * 100}%`;
    }
    header?.classList.toggle("scrolled", window.scrollY > 24);
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
}

export function initDemoForm() {
  const form = document.getElementById("demo-form");
  const doneBox = document.getElementById("form-done");
  const doneSummary = document.getElementById("done-summary");
  const errEl = document.getElementById("form-error");
  const copyBtn = document.getElementById("copy-request");
  const resetBtn = document.getElementById("reset-form");
  const ALLOWED_TYPES = new Set([
    "Café",
    "Restaurant",
    "Boutique Hotel",
    "Houseboat",
  ]);
  let lastSummary = "";
  let lastSubmitAt = 0;
  const DRAFT_KEY = "rmm-demo-draft";

  try {
    const saved = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || "null");
    if (saved && form) {
      ["name", "business", "type", "phone"].forEach((k) => {
        if (typeof saved[k] === "string" && form.elements[k]) {
          form.elements[k].value = saved[k].slice(0, 100);
        }
      });
    }
  } catch {
    /* ignore */
  }

  form?.addEventListener("input", () => {
    try {
      const d = new FormData(form);
      sessionStorage.setItem(
        DRAFT_KEY,
        JSON.stringify({
          name: String(d.get("name") || "").slice(0, 80),
          business: String(d.get("business") || "").slice(0, 100),
          type: ALLOWED_TYPES.has(String(d.get("type")))
            ? String(d.get("type"))
            : "Café",
          phone: String(d.get("phone") || "").slice(0, 20),
        })
      );
    } catch {
      /* ignore */
    }
  });

  form?.addEventListener("submit", (e) => {
    e.preventDefault();
    const nowMs = Date.now();
    if (nowMs - lastSubmitAt < 1500) return;
    const d = new FormData(form);
    const name = String(d.get("name") || "")
      .trim()
      .slice(0, 80);
    const business = String(d.get("business") || "")
      .trim()
      .slice(0, 100);
    const rawType = String(d.get("type") || "Café");
    const type = ALLOWED_TYPES.has(rawType) ? rawType : "Café";
    const phone = String(d.get("phone") || "")
      .trim()
      .slice(0, 20);
    const digits = phone.replace(/\D/g, "");
    if (!name || !business || !phone) {
      errEl.textContent =
        "Please enter your name, business name, and phone or WhatsApp number.";
      errEl.hidden = false;
      return;
    }
    if (digits.length < 10 || digits.length > 15) {
      errEl.textContent =
        "Please enter a valid phone or WhatsApp number (10–15 digits).";
      errEl.hidden = false;
      return;
    }
    if (d.get("consent") !== "on") {
      errEl.textContent =
        "Please tick the consent box to submit your demo request.";
      errEl.hidden = false;
      return;
    }
    errEl.hidden = true;
    lastSubmitAt = nowMs;
    try {
      sessionStorage.removeItem(DRAFT_KEY);
    } catch {
      /* ignore */
    }
    lastSummary = `Name: ${name}\nBusiness: ${business}\nType: ${type}\nPhone/WhatsApp: ${phone}`;
    doneSummary.textContent = lastSummary;
    const waLink = document.getElementById("wa-send");
    if (waLink) {
      waLink.href = `https://wa.me/[WHATSAPP_NUMBER]?text=${encodeURIComponent("RMM Demo Request:\n" + lastSummary)}`;
    }
    form.hidden = true;
    doneBox.hidden = false;
  });

  copyBtn?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(lastSummary);
      copyBtn.textContent = "Copied";
      setTimeout(() => {
        copyBtn.textContent = "Copy details";
      }, 1800);
    } catch {
      copyBtn.textContent = "Copy failed";
    }
  });

  resetBtn?.addEventListener("click", () => {
    try {
      sessionStorage.removeItem(DRAFT_KEY);
    } catch {
      /* ignore */
    }
    form?.reset();
    doneBox.hidden = true;
    form.hidden = false;
  });
}

export function initReveals() {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) {
    document.querySelectorAll(".reveal").forEach((el) => el.classList.add("in-view"));
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add("in-view");
          io.unobserve(e.target);
        }
      });
    },
    { threshold: 0.12 }
  );
  document.querySelectorAll(".reveal").forEach((el) => io.observe(el));
}
