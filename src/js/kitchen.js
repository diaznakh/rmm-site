import { reducedMotion } from "./store.js";
import { applyMode } from "./mode.js";

const LATE_AFTER = 15 * 60;
const pad = (n) => String(n).padStart(2, "0");
const clock = (s) => `${pad(Math.floor(s / 60))}:${pad(Math.floor(s % 60))}`;

// Move a node to a new parent and glide it there from where it was.
function flipMove(node, parent) {
  const others = [...parent.parentElement.parentElement.querySelectorAll(".ticket")].filter((t) => t !== node);
  const before = new Map(others.map((t) => [t, t.getBoundingClientRect()]));
  const first = node.getBoundingClientRect();
  parent.appendChild(node);
  if (reducedMotion.matches) return;
  const glide = (el, from) => {
    const to = el.getBoundingClientRect();
    const dx = from.left - to.left, dy = from.top - to.top;
    if (!dx && !dy) return;
    el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], { duration: 620, easing: "cubic-bezier(.2,.75,.12,1)" });
  };
  glide(node, first);
  before.forEach((rect, el) => glide(el, rect));
}

export function initKitchen() {
  const board = document.querySelector("[data-kds]");
  if (!board) return;
  const cols = {
    new: board.querySelector('[data-col="new"]'),
    prep: board.querySelector('[data-col="prep"]'),
    ready: board.querySelector('[data-col="ready"]'),
  };
  const alldayEl = document.querySelector("[data-allday]");
  const resetBtn = document.querySelector("[data-kds-reset]");
  const initial = Object.fromEntries(Object.entries(cols).map(([k, el]) => [k, el.innerHTML]));
  let t0 = performance.now();
  let lastCounts = {};

  const renderAllDay = () => {
    const counts = {};
    board.querySelectorAll(".ticket:not(.is-leaving) [data-item]").forEach((li) => {
      counts[li.dataset.item] = (counts[li.dataset.item] || 0) + Number(li.dataset.n);
    });
    alldayEl.replaceChildren(...Object.entries(counts).map(([name, n]) => {
      const li = document.createElement("li");
      li.textContent = `${name} × ${n}`;
      if (lastCounts[name] !== undefined && lastCounts[name] !== n) li.classList.add("is-bump");
      return li;
    }));
    lastCounts = counts;
    const empty = !board.querySelector(".ticket:not(.is-leaving)");
    resetBtn.hidden = !empty;
    if (empty) {
      const li = document.createElement("li");
      li.textContent = "Pass is clear";
      alldayEl.append(li);
    }
  };

  const tickTimers = () => {
    const secs = (performance.now() - t0) / 1000;
    board.querySelectorAll(".ticket[data-start]").forEach((t) => {
      const time = t.querySelector("[data-timer]");
      if (!time) return;
      const s = Number(t.dataset.start) + secs;
      time.textContent = clock(s);
      time.dateTime = `PT${Math.floor(s / 60)}M${Math.floor(s % 60)}S`;
      if (t.classList.contains("ticket--prep") && s > LATE_AFTER) {
        t.classList.replace("ticket--prep", "ticket--late");
      }
    });
  };
  setInterval(tickTimers, 1000);

  const toChecks = (ticket) => {
    const ul = ticket.querySelector("ul");
    ul.classList.add("checks");
    ul.querySelectorAll("li").forEach((li) => {
      const label = document.createElement("label");
      const box = document.createElement("input");
      box.type = "checkbox";
      const span = document.createElement("span");
      span.textContent = li.textContent;
      label.append(box, span);
      li.replaceChildren(label);
    });
  };

  const toReady = (ticket) => {
    ticket.classList.remove("ticket--late", "ticket--prep", "ticket--new");
    ticket.classList.add("ticket--ready");
    ticket.removeAttribute("data-start");
    ticket.querySelector("[data-timer]")?.remove();
    const ul = ticket.querySelector("ul");
    ul.classList.remove("checks");
    ul.querySelectorAll("li").forEach((li) => { li.textContent = li.textContent; });
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "ticket__act";
    btn.dataset.act = "pickup";
    btn.textContent = "Pick up";
    ticket.append(btn);
    flipMove(ticket, cols.ready);
  };

  board.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-act]");
    if (!btn) return;
    const ticket = btn.closest(".ticket");
    if (btn.dataset.act === "start") {
      btn.remove();
      ticket.classList.replace("ticket--new", "ticket--prep");
      toChecks(ticket);
      flipMove(ticket, cols.prep);
      ticket.querySelector("input")?.focus({ preventScroll: true });
    } else if (btn.dataset.act === "pickup") {
      ticket.classList.add("is-leaving");
      renderAllDay();
      const gone = () => { ticket.remove(); renderAllDay(); };
      if (reducedMotion.matches) return gone();
      ticket.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateX(40px)" }], { duration: 380, easing: "ease-in" }).finished.then(gone);
    }
  });

  board.addEventListener("change", (e) => {
    const ticket = e.target.closest(".ticket");
    if (!ticket) return;
    const boxes = [...ticket.querySelectorAll("input[type=checkbox]")];
    if (boxes.length && boxes.every((b) => b.checked)) {
      setTimeout(() => {
        if (boxes.every((b) => b.checked) && ticket.isConnected) {
          toReady(ticket);
          ticket.querySelector("[data-act]")?.focus({ preventScroll: true });
        }
      }, 380);
    }
  });

  resetBtn.addEventListener("click", () => {
    Object.entries(cols).forEach(([k, el]) => { el.innerHTML = initial[k]; });
    applyMode(board);
    t0 = performance.now();
    lastCounts = {};
    tickTimers();
    renderAllDay();
    board.querySelector("[data-act]")?.focus({ preventScroll: true });
  });

  tickTimers();
  renderAllDay();
}
