import { feedSteps } from "./printer.js";

const RULES = {
  name: (v) => (v.trim().length >= 2 ? "" : "Add your name."),
  business: (v) => (v.trim().length >= 2 ? "" : "Add your business name."),
  type: (v) => (v ? "" : "Choose the type of venue."),
  phone: (v) => {
    const digits = v.replace(/[\s\-().]/g, "");
    if (/^(\+91|0)?[6-9]\d{9}$/.test(digits) || /^\+[1-9]\d{7,14}$/.test(digits)) return "";
    return "Enter a 10-digit mobile number, or add the country code.";
  },
};
const LABELS = { name: "Name", business: "Business", type: "Type", phone: "Phone" };

export function initDemoForm() {
  const form = document.querySelector("[data-demo-form]");
  if (!form) return;
  const confirm = document.querySelector("[data-demo-confirm]");
  const slip = confirm.querySelector("[data-confirm-slip]");
  const list = confirm.querySelector("[data-confirm-list]");
  const edit = confirm.querySelector("[data-demo-edit]");
  const touched = new Set();

  const check = (name) => {
    const field = form.elements[name];
    const msg = RULES[name](field.value);
    field.setAttribute("aria-invalid", msg ? "true" : "false");
    form.querySelector(`[data-err-for="${name}"]`).textContent = msg;
    return !msg;
  };

  Object.keys(RULES).forEach((name) => {
    const field = form.elements[name];
    field.addEventListener("blur", () => { if (field.value) touched.add(name); if (touched.has(name)) check(name); });
    field.addEventListener("input", () => { if (touched.has(name)) check(name); });
    field.addEventListener("change", () => { if (touched.has(name)) check(name); });
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    Object.keys(RULES).forEach((n) => touched.add(n));
    const results = Object.keys(RULES).map((n) => [n, check(n)]);
    const firstBad = results.find(([, ok]) => !ok);
    if (firstBad) { form.elements[firstBad[0]].focus(); return; }

    const data = Object.fromEntries(Object.keys(RULES).map((n) => [n, form.elements[n].value.trim()]));
    list.replaceChildren(...Object.entries(data).map(([k, v]) => {
      const row = document.createElement("div");
      const dt = document.createElement("dt");
      const dd = document.createElement("dd");
      dt.textContent = LABELS[k];
      dd.textContent = v;
      row.append(dt, dd);
      return row;
    }));
    // Hook for the booking backend (e.g. a Cloudflare Pages Function).
    window.dispatchEvent(new CustomEvent("rmm:demo-request", { detail: data }));

    form.hidden = true;
    confirm.hidden = false;
    slip.style.setProperty("--feed", "0");
    confirm.focus({ preventScroll: true });
    feedSteps(slip, { steps: 9 });
  });

  edit.addEventListener("click", () => {
    confirm.hidden = true;
    form.hidden = false;
    form.elements.name.focus();
  });
}
