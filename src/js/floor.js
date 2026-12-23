import { reducedMotion } from "./store.js";
import { applyMode } from "./mode.js";

export function initFloor() {
  const feed = document.querySelector("[data-feed]");
  if (!feed) return;
  const list = feed.querySelector(".feed__list");
  const replay = feed.querySelector("[data-feed-replay]");
  const initial = list.innerHTML;

  const leave = (row, delay = 0) => new Promise((resolve) => {
    row.querySelector("button").disabled = true;
    setTimeout(() => {
      row.classList.add("is-leaving");
      const done = () => { row.remove(); resolve(); };
      if (reducedMotion.matches) return done();
      row.addEventListener("transitionend", (e) => { if (e.propertyName === "max-height") done(); }, { once: true });
      setTimeout(done, 700);
    }, delay);
  });

  const afterChange = () => {
    if (!list.querySelector(".call")) {
      replay.hidden = false;
      replay.focus({ preventScroll: true });
    } else {
      list.querySelector(".call button:not(:disabled)")?.focus({ preventScroll: true });
    }
  };

  list.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-call]");
    if (!btn) return;
    const row = btn.closest(".call");
    if (btn.dataset.call === "settle") {
      // Settling a bill clears every open call for that table and resets it.
      const rows = [...list.querySelectorAll(`.call[data-table="${row.dataset.table}"]`)];
      await Promise.all(rows.map((r, i) => leave(r, i * 90)));
    } else {
      await leave(row);
    }
    afterChange();
  });

  replay.addEventListener("click", () => {
    list.innerHTML = initial;
    applyMode(list);
    replay.hidden = true;
    list.querySelector("button")?.focus({ preventScroll: true });
  });
}
