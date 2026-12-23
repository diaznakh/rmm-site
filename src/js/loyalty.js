import { reducedMotion } from "./store.js";

const SLOTS = 8;
const STAMP = `<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="58" fill="#C8FF00"/><circle cx="60" cy="60" r="50" fill="none" stroke="#07080D" stroke-width="2" stroke-dasharray="3 5"/><path d="M60 22L70 50L98 60L70 70L60 98L50 70L22 60L50 50Z" fill="#07080D"/></svg>`;

export function initLoyalty() {
  const card = document.querySelector("[data-stampcard]");
  if (!card) return;
  const list = card.querySelector("[data-stamps]");
  const btn = card.querySelector("[data-stamp-btn]");
  let count = 3;

  list.innerHTML = Array.from({ length: SLOTS }, (_, i) => `<li${i < count ? ' class="is-stamped"' : ""}>${i < count ? STAMP : ""}</li>`).join("");
  const slots = [...list.children];
  list.setAttribute("aria-label", `${count} of ${SLOTS} visits stamped`);

  const sync = () => {
    list.setAttribute("aria-label", `${count} of ${SLOTS} visits stamped`);
    btn.textContent = count >= SLOTS ? "Redeem reward" : "Settle a visit";
  };

  btn.addEventListener("click", () => {
    if (count >= SLOTS) {
      slots.forEach((li, i) => {
        const clear = () => { li.className = ""; li.innerHTML = ""; };
        if (reducedMotion.matches) return clear();
        li.firstElementChild?.animate([{ opacity: 1 }, { opacity: 0, transform: "scale(.85)" }], { duration: 260, delay: i * 40, fill: "forwards" }).finished.then(clear);
      });
      count = 0;
      sync();
      return;
    }
    const li = slots[count];
    li.className = "is-stamped is-landing";
    li.innerHTML = STAMP;
    count += 1;
    if (!reducedMotion.matches) {
      card.classList.remove("is-thud");
      void card.offsetWidth;
      card.classList.add("is-thud");
    }
    li.addEventListener("animationend", () => li.classList.remove("is-landing"), { once: true });
    sync();
  });
}
