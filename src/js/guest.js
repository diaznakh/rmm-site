import { store, totals, inr, reducedMotion } from "./store.js";

const MAX_QTY = 9;

export function initGuest() {
  const root = document.querySelector("[data-guest]");
  if (!root) return;
  const vegBtn = root.querySelector("[data-veg-only]");
  const totalEl = root.querySelector("[data-tab-total]");
  const dishes = [...root.querySelectorAll("[data-dish]")];
  const keyOf = { kahwa: "kahwa", rogan: "rogan", tsot: "tsot", gushtaba: "gushtaba" };

  dishes.forEach((li) => {
    const key = keyOf[li.dataset.dish];
    li.querySelectorAll("[data-step]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const s = store.get();
        if (key === "gushtaba" && s.eightySix) return;
        const next = Math.max(0, Math.min(MAX_QTY, s.order[key] + Number(btn.dataset.step)));
        store.set({ order: { ...s.order, [key]: next } });
      });
    });
    li.querySelectorAll("[data-portion]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const s = store.get();
        store.set({ order: { ...s.order, portion: btn.dataset.portion } });
      });
    });
  });

  vegBtn.addEventListener("click", () => store.set((s) => ({ vegOnly: !s.vegOnly })));

  let shown = null;
  let raf = 0;
  const rollTotal = (to) => {
    cancelAnimationFrame(raf);
    if (shown === null || reducedMotion.matches) { shown = to; totalEl.textContent = inr(to); return; }
    const from = shown;
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / 420);
      shown = Math.round(from + (to - from) * (1 - Math.pow(1 - t, 3)));
      totalEl.textContent = inr(shown);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  };

  store.subscribe((s) => {
    vegBtn.setAttribute("aria-pressed", String(s.vegOnly));
    dishes.forEach((li) => {
      const key = keyOf[li.dataset.dish];
      const qty = s.order[key];
      li.hidden = s.vegOnly && li.dataset.veg !== "true";
      li.querySelectorAll("[data-qty], [data-qty-label]").forEach((el) => { el.textContent = String(qty); });
      li.querySelectorAll("[data-portion]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.portion === s.order.portion)));
      const minus = li.querySelector('[data-step="-1"]');
      const plus = li.querySelector('[data-step="1"]');
      if (minus) minus.disabled = qty <= 0;
      if (plus) plus.disabled = qty >= MAX_QTY;
      if (key === "gushtaba") li.classList.toggle("is-86", s.eightySix);
    });
    rollTotal(totals(s).subtotal);
  });
}
