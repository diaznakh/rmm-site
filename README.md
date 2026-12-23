# RMM Management System — marketing site

A single-page marketing site for RMM, multi-tenant QR ordering and service operations for cafés, restaurants, boutique hotels and houseboats in Srinagar, Kashmir. The RMM Style Tile is the design source of truth.

Built with Vite and plain ES modules. The 3D scenes use CSS 3D transforms (no WebGL), and fonts are self-hosted through Fontsource.

## Develop

```sh
npm install
npm run dev        # http://localhost:5180
npm run build      # outputs dist/
npm run preview    # serves dist/ on http://localhost:4180
```

## Check

`npm run check` drives the built site in headless Chrome (needs `playwright-core` and a local Chrome; set `CHROME` to its path). It checks every interaction, horizontal overflow from 360px to 1920px, that Rozha One never renders below 28px, the absence of demo links or PINs, reduced motion, and console or network errors.

```sh
npm run build && npm run preview &
npm i --no-save playwright-core
npm run check -- http://127.0.0.1:4180/
npx github:AdrianKrebs/design-slop-cop http://127.0.0.1:4180/
```

## Deploy to Cloudflare Pages

Connect the repository in Cloudflare Pages with these settings:

- Framework preset: None
- Build command: `npm run build`
- Build output directory: `dist`
- Environment variable: `NODE_VERSION=22`

`public/_headers` sets the security headers, a strict Content Security Policy, and long-lived caching for hashed files in `/assets/`.

## Demo request form

The form validates on the client and shows a confirmation summary, but it does not send anything yet. On success it dispatches a `rmm:demo-request` event on `document` with `{ name, business, type, phone }` in `event.detail`.

To deliver requests, add a Pages Function at `functions/api/demo.js` (for example, one that sends an email or writes to a database), then post to it from the listener:

```js
document.addEventListener("rmm:demo-request", (event) => {
  fetch("/api/demo", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(event.detail),
  });
});
```

`connect-src 'self'` in the CSP already allows same-origin requests.

## Structure

- `index.html`: all sections, in order: header, hero, guests, kitchen pass, floor feed, owner's desk, loyalty, infrastructure, demo request, footer.
- `src/css/base.css`: tokens, type, buttons, bands.
- `src/css/stage.css`: the hero stage, devices, thermal printer and cobalt key tag. Palette is midnight `#07080D`, electric cobalt `#2F5BFF`, and acid lime `#C8FF00` only.
- `src/css/bands.css`: the section scenes and the form.
- `src/js/store.js`: shared order state (guest phone, invoice, 86 toggle).
- `src/js/mode.js`: the Restaurant and Houseboat switch for table and room codes.
- `src/js/stage.js`: camera, pointer parallax, scroll choreography, click-to-focus.
- `src/js/keytag.js`: damped pendulum and two-sided flip for the key tag.
- `src/js/printer.js`: stepped thermal paper feed.
- `src/js/qr-data.js`: pre-generated QR matrices. They encode plain text (`RMM T-04`, `RMM R-102`), not links.

Sales figures in the owner's desk are sample data and are labelled as such.
