# RMM Management System

Real-time interactive Three.js WebGL hospitality showcase — Blender 5.3 Cycles GLB (Draco) + twilight HDRI, scroll-scrubbed orbital camera, and Hatom-style editorial sections.

## Stack

- Vite (static multi-page build)
- three.js (WebGL + GLTF/Draco + RGBE + bloom)
- Lenis (optional smooth scrolling)
- Pure static `dist/` for Cloudflare Pages

All runtime dependencies are MIT-licensed. See `THIRD_PARTY_NOTICES.md`.

## Develop

```sh
npm install
npm run dev
```

## Build

```sh
npm run build
```

Outputs a static site in `dist/` including `_headers`, `robots.txt`, `sitemap.xml`, favicon, `/3d` assets, and Draco decoders.

## Preview

```sh
npm run preview
```
