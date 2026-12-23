import { store, orderLines, totals, inr } from "./store.js";
import { CODES } from "./mode.js";
import { QR } from "./qr-data.js";

const HOURS = ["11", "12", "1", "2", "3", "4", "5", "6", "7"];
const SAMPLE = [0.34, 0.58, 0.84, 0.94, 0.62, 0.38, 0.46, 0.72, 0.8];
const money = (n) => n.toFixed(2);

function qrPath(rows) {
  let d = "";
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) if (row[x] === "1") d += `M${x} ${y}h1v1h-1z`;
  });
  return d;
}

export function initOwner() {
  const desk = document.querySelector("#owner");
  if (!desk) return;

  const bars = desk.querySelector("[data-bars]");
  bars.innerHTML = SAMPLE.map((v, i) => `<div class="bar" style="--v:${v}"><i style="transition-delay:${i * 45}ms"></i></div>`).join("");
  const axis = document.createElement("div");
  axis.className = "bars__axis";
  axis.setAttribute("aria-hidden", "true");
  axis.innerHTML = HOURS.map((h) => `<span>${h}</span>`).join("");
  bars.after(axis);
  bars.setAttribute("role", "img");
  bars.setAttribute("aria-label", "Sales by hour from 11 am to 7 pm, peaking at 2 pm. Sample data.");

  // Sidebar points at the panel it owns.
  const navButtons = [...desk.querySelectorAll(".owner-side [data-panel]")];
  navButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      navButtons.forEach((b) => b.removeAttribute("aria-current"));
      btn.setAttribute("aria-current", "true");
      desk.querySelectorAll("[data-panel-target]").forEach((p) => {
        const hit = p.dataset.panelTarget.split(" ").includes(btn.dataset.panel);
        p.classList.toggle("is-lit", hit);
      });
      clearTimeout(btn._t);
      btn._t = setTimeout(() => desk.querySelectorAll(".is-lit").forEach((p) => p.classList.remove("is-lit")), 1400);
    });
  });

  const linesEl = desk.querySelector("[data-invoice-lines]");
  const cgstEl = desk.querySelector("[data-cgst]");
  const sgstEl = desk.querySelector("[data-sgst]");
  const totalEl = desk.querySelector("[data-invoice-total]");
  const stock = desk.querySelector("[data-stock]");
  const stockState = desk.querySelector("[data-stock-state]");
  const eightySix = desk.querySelector("[data-eighty-six]");
  const qr = desk.querySelector("[data-qr]");

  eightySix.addEventListener("click", () => {
    store.set((s) => ({ eightySix: !s.eightySix, order: s.eightySix ? s.order : { ...s.order, gushtaba: 0 } }));
  });

  let lastMode = null;
  store.subscribe((s) => {
    const lines = orderLines(s);
    linesEl.replaceChildren(...lines.map((l) => {
      const row = document.createElement("div");
      const dt = document.createElement("dt");
      const dd = document.createElement("dd");
      dt.textContent = l.label;
      dd.textContent = money(l.amount);
      row.append(dt, dd);
      return row;
    }));
    const t = totals(s);
    cgstEl.textContent = money(t.cgst);
    sgstEl.textContent = money(t.sgst);
    totalEl.textContent = inr(t.total, 2);

    eightySix.setAttribute("aria-pressed", String(s.eightySix));
    eightySix.textContent = s.eightySix ? "Back on the menu" : "86 this dish";
    stock.classList.toggle("is-86", s.eightySix);
    stockState.textContent = s.eightySix ? "86’d · hidden from guests" : "Available on the menu";

    if (s.mode !== lastMode) {
      lastMode = s.mode;
      const code = CODES[s.mode].b;
      const rows = QR[code];
      qr.setAttribute("viewBox", `-2 -2 ${rows.length + 4} ${rows.length + 4}`);
      qr.setAttribute("shape-rendering", "crispEdges");
      qr.setAttribute("aria-label", `QR code for ${code}`);
      qr.innerHTML = `<rect x="-2" y="-2" width="${rows.length + 4}" height="${rows.length + 4}" fill="#C8FF00"/><path fill="#07080D" d="${qrPath(rows)}"/>`;
    }
  });
}
