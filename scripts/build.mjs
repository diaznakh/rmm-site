import fs from "node:fs";
import path from "node:path";

const dist = path.resolve("dist");
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });

for (const entry of ["index.html", "css", "js", "assets", "_headers", "robots.txt"]) {
  if (fs.existsSync(entry)) {
    fs.cpSync(entry, path.join(dist, entry), { recursive: true });
  }
}
console.log("Built static rmm-site into dist/");
