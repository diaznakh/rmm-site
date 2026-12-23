// End-to-end check: interactions, overflow, type rules, console errors.
// Usage: node scripts/check.mjs [url]   (needs playwright-core + Chrome)
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require("playwright-core")); } catch { ({ chromium } = require("/tmp/pw/node_modules/playwright-core")); }

const url = process.argv[2] || "http://127.0.0.1:4180/";
const executablePath = process.env.CHROME || "/usr/local/bin/google-chrome";
const browser = await chromium.launch({ executablePath });
const errors = [];

async function page(width, height = 900, opts = {}) {
  const p = await browser.newPage({ viewport: { width, height }, ...opts });
  p.on("console", (m) => { if (m.type() === "error") errors.push(`${width}px console: ${m.text()}`); });
  p.on("pageerror", (e) => errors.push(`${width}px pageerror: ${e.message}`));
  p.on("response", (r) => { if (r.status() >= 400) errors.push(`${width}px HTTP ${r.status()} ${r.url()}`); });
  await p.goto(url, { waitUntil: "networkidle" });
  return p;
}

// 1. No horizontal overflow, Rozha One never under 28px.
for (const w of [360, 390, 414, 768, 1024, 1280, 1440, 1920]) {
  const p = await page(w);
  await p.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); }
    window.scrollTo(0, 0);
  });
  const sw = await p.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(sw <= w, `horizontal overflow at ${w}px: scrollWidth ${sw}`);
  const small = await p.evaluate(() => [...document.querySelectorAll("body *")]
    .filter((el) => el.childNodes.length && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()))
    .filter((el) => getComputedStyle(el).fontFamily.includes("Rozha") && parseFloat(getComputedStyle(el).fontSize) < 28)
    .map((el) => `${el.className || el.tagName}: ${getComputedStyle(el).fontSize}`));
  assert.deepEqual(small, [], `Rozha One under 28px at ${w}px`);
  await p.close();
}

// 2. Interactions at desktop size.
const p = await page(1440);
const text = (sel) => p.locator(sel).first().innerText();

// Mode toggle switches every code on the page.
assert.equal(await p.locator('[data-code="b"]').count() > 6, true);
await p.click('[data-mode-set="houseboat"]');
assert.equal(await p.getAttribute('[data-mode-set="houseboat"]', "aria-pressed"), "true");
const codes = await p.$$eval('[data-code="b"]', (els) => [...new Set(els.map((e) => e.textContent))]);
assert.deepEqual(codes, ["R-102"]);
assert.equal(await text('.call[data-table="a"] span'), "Housekeeping");
await p.waitForFunction(() => document.querySelector("[data-kot-code]").textContent === "R-102", null, { timeout: 8000 });
await p.click('[data-mode-set="restaurant"]');
assert.deepEqual(await p.$$eval('[data-code="b"]', (els) => [...new Set(els.map((e) => e.textContent))]), ["T-04"]);

// Hero device focus and close.
await p.click('[data-device="phone"]');
assert.equal(await p.getAttribute('[data-device="phone"]', "aria-pressed"), "true");
assert.equal(await p.isVisible("[data-stage-close]"), true);
await p.keyboard.press("Escape");
assert.equal(await p.getAttribute('[data-device="phone"]', "aria-pressed"), "false");

// Guest phone: running tab, portion, veg filter.
assert.equal(await text("[data-tab-total]"), "₹840");
await p.click('[data-portion="half"]');
await p.waitForTimeout(600);
assert.equal(await text("[data-tab-total]"), "₹610");
assert.match(await text("[data-invoice-total]"), /₹640\.50/);
await p.click('[data-portion="full"]');
await p.click('[data-dish="kahwa"] [data-step="1"]');
await p.waitForTimeout(600);
assert.equal(await text("[data-tab-total]"), "₹960");
await p.click('[data-dish="kahwa"] [data-step="-1"]');
await p.click("[data-veg-only]");
assert.equal(await p.isHidden('[data-dish="rogan"]'), true);
await p.click("[data-veg-only]");
assert.equal(await p.isVisible('[data-dish="rogan"]'), true);

// Owner: invoice matches the style tile, 86 marks Gushtaba sold out on the guest phone.
await p.waitForTimeout(600);
assert.equal(await text("[data-invoice-total]"), "₹882.00");
assert.equal(await text("[data-cgst]"), "21.00");
await p.click("[data-eighty-six]");
assert.equal(await p.getAttribute("[data-eighty-six]", "aria-pressed"), "true");
assert.equal(await p.locator('[data-dish="gushtaba"].is-86').count(), 1);
await p.click("[data-eighty-six]");
assert.equal(await p.locator("[data-qr] path").count(), 1);

// Kitchen: finishing the late ticket moves it to Ready; pick up clears it.
const late = p.locator('.ticket[data-ticket="b"]');
for (const box of await late.locator("input[type=checkbox]").all()) await box.check();
await p.waitForTimeout(1200);
assert.equal(await p.locator('[data-col="ready"] .ticket[data-ticket="b"]').count(), 1);
await p.click('.ticket[data-ticket="a"] [data-act="start"]');
await p.waitForTimeout(800);
assert.equal(await p.locator('[data-col="prep"] .ticket[data-ticket="a"]').count(), 1);
await p.click('.ticket[data-ticket="c"] [data-act="pickup"]');
await p.waitForTimeout(700);
assert.equal(await p.locator('.ticket[data-ticket="c"]').count(), 0);
assert.doesNotMatch(await text("[data-allday]"), /Yakhni/);

// Floor feed: Done removes a row; Settle clears that table.
await p.click('.call[data-table="a"] [data-call="done"]');
await p.waitForTimeout(800);
assert.equal(await p.locator('.call[data-table="a"]').count(), 0);
await p.click('[data-call="settle"]');
await p.waitForTimeout(1000);
assert.equal(await p.locator('.call[data-table="b"]').count(), 0);

// Loyalty: next slot gets stamped.
assert.equal(await p.locator(".stamps li.is-stamped").count(), 3);
await p.click("[data-stamp-btn]");
assert.equal(await p.locator(".stamps li.is-stamped").count(), 4);

// Demo form: validation, then confirmation summary.
await p.click("[data-demo-form] button[type=submit]");
assert.equal(await p.getAttribute("#f-name", "aria-invalid"), "true");
assert.match(await text('[data-err-for="phone"]'), /10-digit/);
await p.fill("#f-name", "Aamir Shah");
await p.fill("#f-biz", "Lake View Houseboat");
await p.selectOption("#f-type", "Houseboat");
await p.fill("#f-phone", "12345");
await p.click("[data-demo-form] button[type=submit]");
assert.equal(await p.getAttribute("#f-phone", "aria-invalid"), "true");
await p.fill("#f-phone", "+91 98765 43210");
await p.click("[data-demo-form] button[type=submit]");
assert.equal(await p.isVisible("[data-demo-confirm]"), true);
assert.match(await text("[data-confirm-list]"), /Lake View Houseboat/);

// Conversion rules: no public demo links, test URLs or PINs.
const html = await p.content();
assert.doesNotMatch(html, /\bPIN\b|pin code|demo\.|\/demo\b|test link/i);
assert.equal(await p.locator('a[href^="http"]').count(), 0);
await p.close();

// 3. Reduced motion still works (no animation dependence).
const rm = await page(390, 844, { reducedMotion: "reduce" });
await rm.click('[data-mode-set="houseboat"]');
await rm.waitForFunction(() => document.querySelector("[data-kot-code]").textContent === "R-102", null, { timeout: 8000 });
await rm.close();

await browser.close();
assert.deepEqual(errors, [], "console or network errors");
console.log("All checks passed: overflow 360–1920px, Rozha ≥ 28px, interactions, form, reduced motion, no errors.");
