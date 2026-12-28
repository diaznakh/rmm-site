import fs from "node:fs";
import path from "node:path";
import { build } from "vite";

const root = path.resolve(".");
const dist = path.join(root, "dist");

const headerSub = fs
  .readFileSync(path.join(root, "partials", "header-sub.html"), "utf8")
  .trim();
const footer = fs
  .readFileSync(path.join(root, "partials", "footer.html"), "utf8")
  .trim();

const htmlFiles = fs.readdirSync(root).filter((f) => f.endsWith(".html"));

/** Inject shared nav/footer markers before Vite packs the pages. */
for (const file of htmlFiles) {
  const filePath = path.join(root, file);
  const original = fs.readFileSync(filePath, "utf8");
  const injected = original
    .replace("<!-- @header-sub -->", headerSub)
    .replace("<!-- @footer -->", footer);
  if (injected !== original) {
    fs.writeFileSync(filePath, injected);
  }
}

try {
  await build();
} finally {
  // Restore markers so source stays maintainable after build.
  for (const file of htmlFiles) {
    const filePath = path.join(root, file);
    let html = fs.readFileSync(filePath, "utf8");
    if (html.includes(headerSub)) {
      html = html.replace(headerSub, "<!-- @header-sub -->");
    }
    if (html.includes(footer)) {
      html = html.replace(footer, "<!-- @footer -->");
    }
    fs.writeFileSync(filePath, html);
  }
}

// Ensure Cloudflare static extras survived the pack.
for (const extra of ["_headers", "robots.txt", "sitemap.xml"]) {
  const from = path.join(root, "public", extra);
  const to = path.join(dist, extra);
  if (fs.existsSync(from) && !fs.existsSync(to)) {
    fs.copyFileSync(from, to);
  }
}

const favicon = path.join(dist, "assets", "favicon.svg");
if (!fs.existsSync(favicon)) {
  console.warn("Warning: assets/favicon.svg missing from dist/");
}

const screens = path.join(dist, "assets", "screens");
const frames = path.join(dist, "assets", "frames");
const screenCount = fs.existsSync(screens)
  ? fs.readdirSync(screens).filter((f) => /\.(png|webp)$/i.test(f)).length
  : 0;
const frameCount = fs.existsSync(frames)
  ? fs.readdirSync(frames).filter((f) => f.endsWith(".webp")).length
  : 0;

console.log(
  `Built static rmm-site into dist/ (${htmlFiles.length} pages, ${frameCount} cinema frames, ${screenCount} screens)`
);
