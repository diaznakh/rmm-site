import fs from "node:fs";
import path from "node:path";

const dist = path.resolve("dist");
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });

const headerSub = fs.readFileSync(path.join("partials", "header-sub.html"), "utf8").trim();
const footer = fs.readFileSync(path.join("partials", "footer.html"), "utf8").trim();

const htmlFiles = fs.readdirSync(".").filter((f) => f.endsWith(".html"));
for (const file of htmlFiles) {
  const html = fs
    .readFileSync(file, "utf8")
    .replace("<!-- @header-sub -->", headerSub)
    .replace("<!-- @footer -->", footer);
  fs.writeFileSync(path.join(dist, file), html);
}

for (const entry of ["css", "js", "assets", "_headers", "robots.txt"]) {
  if (fs.existsSync(entry)) {
    fs.cpSync(entry, path.join(dist, entry), { recursive: true });
  }
}

console.log(`Built static rmm-site into dist/ (${htmlFiles.length} pages)`);
