import { defineConfig } from "vite";
import { resolve } from "node:path";

const pages = [
  "index",
  "about",
  "pricing",
  "contact",
  "privacy",
  "terms",
  "refund",
];

export default defineConfig({
  root: ".",
  publicDir: "public",
  build: {
    outDir: "dist",
    emptyOutDir: true,
    assetsDir: "assets/build",
    cssCodeSplit: true,
    rollupOptions: {
      input: Object.fromEntries(
        pages.map((name) => [name, resolve(__dirname, `${name}.html`)])
      ),
    },
  },
  server: {
    port: 5173,
    strictPort: true,
  },
});
