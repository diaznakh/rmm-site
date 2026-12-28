/**
 * 8-chapter walkthrough synced to the 210-frame metamorphosis sequence.
 * Frames are 1-indexed in product docs; arrays below use inclusive 0-based indices.
 */
export const FRAME_COUNT = 210;

export const HERO_FRAME_END = 21; // frames 1–22

export const CHAPTERS = [
  {
    index: 0,
    num: "01",
    label: "Guest QR Menu",
    frameStart: 22, // 23
    frameEnd: 44, // 45
    screen: "01-guest-menu-phone.png",
    device: "phone",
    titleHtml: `Veg marks, portions, <em>prep times.</em>`,
    body: "Chinar Brew & Kitchen — Half and Full variants, veg-only filtering, and prep-time cues right in the browser.",
  },
  {
    index: 1,
    num: "02",
    label: "Guest Cart & Checkout",
    frameStart: 45, // 46
    frameEnd: 66, // 67
    screen: "02-guest-checkout-phone.png",
    device: "phone",
    titleHtml: `Live cart. Clear <em>GST.</em>`,
    body: "Running totals update instantly with server-side CGST/SGST and UPI, table QR, or at-counter payment.",
  },
  {
    index: 2,
    num: "03",
    label: "Guest Live Tab",
    frameStart: 67, // 68
    frameEnd: 87, // 88
    screen: "03-guest-tab-phone.png",
    device: "phone",
    titleHtml: `Real-time tracker. <em>One bill.</em>`,
    body: "Guests follow every ticket live and settle a combined table tab without calling for the cheque.",
  },
  {
    index: 3,
    num: "04",
    label: "Service Feed Confirm",
    frameStart: 88, // 89
    frameEnd: 109, // 110
    screen: "04-service-feed-confirm-tablet.png",
    device: "tablet",
    titleHtml: `Floor confirms <em>every</em> ticket.`,
    body: "Staff accept incoming table orders and guest requests on one live service feed before the pass starts cooking.",
  },
  {
    index: 4,
    num: "05",
    label: "KDS Live Cooking Ticket",
    frameStart: 110, // 111
    frameEnd: 132, // 133
    screen: "05-kds-live-order-tablet.png",
    device: "tablet",
    titleHtml: `Timers on the <em>pass.</em>`,
    body: "Kitchen display wakes with chimes, live prep timers, and all-day counts as the ticket radiates into the cook line.",
  },
  {
    index: 5,
    num: "06",
    label: "Service Ready & Settle",
    frameStart: 133, // 134
    frameEnd: 155, // 156
    screen: "06-service-ready-settle-tablet.png",
    device: "tablet",
    titleHtml: `Ready to serve. <em>Settle now.</em>`,
    body: "Ready-to-serve alerts reach the floor instantly with one-tap table settlement when the guest is done.",
  },
  {
    index: 6,
    num: "07",
    label: "Owner Branch Command",
    frameStart: 156, // 157
    frameEnd: 181, // 182
    screen: "07-owner-branch-dashboard-tablet.png",
    device: "tablet",
    titleHtml: `The owner’s <em>desk.</em>`,
    body: "Daily sales, open tabs, hourly peak chart, and live requests — one branch command center.",
  },
  {
    index: 7,
    num: "08",
    label: "All Branches HQ",
    frameStart: 182, // 183
    frameEnd: 209, // 210
    screen: "08-hq-all-branches-tablet.png",
    device: "tablet",
    titleHtml: `Five branches. <em>One HQ.</em>`,
    body: "Multi-location command view across all Amigos branches — sales, open tickets, and live floor health.",
  },
];

export function frameUrl(index) {
  const n = String(Math.max(1, Math.min(FRAME_COUNT, index + 1))).padStart(3, "0");
  return `/assets/frames/frame-${n}.webp`;
}

export function screenUrl(filename) {
  return `/assets/screens/${filename}`;
}

export function chapterForFrame(frameIndex) {
  const f = Math.max(0, Math.min(FRAME_COUNT - 1, Math.round(frameIndex)));
  if (f <= HERO_FRAME_END) return null;
  for (const ch of CHAPTERS) {
    if (f >= ch.frameStart && f <= ch.frameEnd) return ch;
  }
  return CHAPTERS[CHAPTERS.length - 1];
}

/** Map normalized scroll progress 0..1 → frame 0..209 */
export function frameFromProgress(t) {
  return Math.max(0, Math.min(FRAME_COUNT - 1, t * (FRAME_COUNT - 1)));
}
