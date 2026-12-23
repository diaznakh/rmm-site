import { store } from "./store.js";

export const CODES = {
  restaurant: { a: "T-01", b: "T-04", c: "T-07" },
  houseboat: { a: "R-101", b: "R-102", c: "R-105" },
};

export function applyMode(root = document) {
  const { mode } = store.get();
  const codes = CODES[mode];
  root.querySelectorAll("[data-code]").forEach((el) => {
    el.textContent = codes[el.dataset.code];
  });
  root.querySelectorAll("[data-mode-text]").forEach((el) => {
    try {
      el.textContent = JSON.parse(el.dataset.modeText)[mode];
    } catch { /* keep authored text */ }
  });
}

export function initMode() {
  const buttons = document.querySelectorAll("[data-mode-set]");
  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const mode = btn.dataset.modeSet;
      if (mode === store.get().mode) return;
      store.set({ mode });
    });
  });

  let last = null;
  store.subscribe(({ mode }) => {
    if (mode === last) return;
    last = mode;
    document.documentElement.dataset.mode = mode;
    buttons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.modeSet === mode)));
    applyMode();
  });
}
