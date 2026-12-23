// One shared order so the guest phone, kitchen and invoice stay in step.
export const PRICES = { kahwa: 120, roganHalf: 290, roganFull: 520, tsot: 20, gushtaba: 650 };

const state = {
  mode: "restaurant",
  vegOnly: false,
  eightySix: false,
  order: { kahwa: 2, rogan: 1, portion: "full", tsot: 4, gushtaba: 0 },
};

const listeners = new Set();

export const store = {
  get: () => state,
  set(patch) {
    Object.assign(state, typeof patch === "function" ? patch(state) : patch);
    listeners.forEach((fn) => fn(state));
  },
  subscribe(fn) {
    listeners.add(fn);
    fn(state);
    return () => listeners.delete(fn);
  },
};

export function orderLines({ order }) {
  const lines = [];
  if (order.rogan > 0) {
    const full = order.portion === "full";
    const each = full ? PRICES.roganFull : PRICES.roganHalf;
    lines.push({ label: `Rogan Josh ${full ? "Full" : "Half"}${order.rogan > 1 ? ` × ${order.rogan}` : ""}`, amount: each * order.rogan });
  }
  if (order.kahwa > 0) lines.push({ label: `Kahwa × ${order.kahwa}`, amount: PRICES.kahwa * order.kahwa });
  if (order.tsot > 0) lines.push({ label: `Tsot × ${order.tsot}`, amount: PRICES.tsot * order.tsot });
  if (order.gushtaba > 0) lines.push({ label: `Gushtaba × ${order.gushtaba}`, amount: PRICES.gushtaba * order.gushtaba });
  return lines;
}

export function totals(s) {
  const subtotal = orderLines(s).reduce((sum, l) => sum + l.amount, 0);
  const gstHalf = Math.round(subtotal * 2.5) / 100;
  return { subtotal, cgst: gstHalf, sgst: gstHalf, total: subtotal + gstHalf * 2 };
}

export const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
export const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
export const inr = (n, decimals = 0) =>
  "₹" + n.toLocaleString("en-IN", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
