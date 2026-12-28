# RMM Management System

Cinema-grade scroll-scrubbed hospitality product showcase for restaurants and houseboats — locked 60fps 2D `<canvas>` frame sequence with Retina product screenshots.

## Stack

- Vite (static multi-page build)
- Lenis (optional smooth scrolling)
- Native 2D canvas scroll-scrub (210 WebP frames)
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

Outputs a static site in `dist/` including `_headers`, `robots.txt`, `sitemap.xml`, favicon, cinema frames, and product screenshots.

## Preview

```sh
npm run preview
```
