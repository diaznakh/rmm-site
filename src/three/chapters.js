/** Canonical 13-chapter walkthrough copy + device texture keys. */
export const CHAPTERS = [
  {
    index: 0,
    num: "01",
    label: "Welcome Hub",
    phone: "01-welcome-hub",
    tablet: null,
    layout: "phone",
    titleHtml: `Guests scan. <em>Nothing</em> to install.`,
    body: "One QR opens the menu, loyalty card, table Wi-Fi, Sudoku, and suggestion box right in the browser.",
  },
  {
    index: 1,
    num: "02",
    label: "Loyalty Stamp Card",
    phone: "02-loyalty",
    tablet: null,
    layout: "phone",
    titleHtml: `Phone-number <em>stamp</em> cards.`,
    body: "One stamp is awarded automatically when a visit is settled. No app, no plastic card to lose.",
  },
  {
    index: 2,
    num: "03",
    label: "Suggestion Box",
    phone: "03-suggestion",
    tablet: null,
    layout: "phone",
    titleHtml: `Honest feedback, <em>privately.</em>`,
    body: "Guests send anonymous notes straight to the owner dashboard before they leave the table.",
  },
  {
    index: 3,
    num: "04",
    label: "Guest QR Menu",
    phone: "04-menu",
    tablet: null,
    layout: "phone",
    titleHtml: `Veg marks, portions, <em>prep times.</em>`,
    body: "Half and Full variants, instant search, veg-only filtering, and original dish artwork.",
  },
  {
    index: 4,
    num: "05",
    label: "Running Cart",
    phone: "05-cart",
    tablet: null,
    layout: "phone",
    titleHtml: `Live cart, <em>always</em> in reach.`,
    body: "Every item updates the running total immediately with zero page reloads.",
  },
  {
    index: 5,
    num: "06",
    label: "Checkout & GST",
    phone: "06-checkout",
    tablet: null,
    layout: "phone",
    titleHtml: `Clear GST <em>before</em> confirming.`,
    body: "CGST and SGST calculated server-side with UPI apps, table QR, or at-counter payment options.",
  },
  {
    index: 6,
    num: "07",
    label: "Order #1026 → KDS",
    phone: "07-tracker",
    tablet: "09-kds",
    layout: "both",
    pulse: true,
    titleHtml: `One tap. Straight <em>to the pass.</em>`,
    body: "Order #1026 tracks live on the guest phone while the kitchen display wakes with a chime, timer, and all-day count.",
  },
  {
    index: 7,
    num: "08",
    label: "Call Staff",
    phone: "08-call-staff",
    tablet: "09-kds",
    layout: "both",
    pulse: true,
    titleHtml: `Water, waiter, or <em>the bill.</em>`,
    body: "Guests request service from their seat while the kitchen stays focused on cooking.",
  },
  {
    index: 8,
    num: "09",
    label: "Waiter Floor Feed",
    phone: "08-call-staff",
    tablet: "10-staff",
    layout: "tablet",
    titleHtml: `The floor hears <em>every</em> call.`,
    body: "Requests, ready-to-serve dishes, and active tables land on one live feed with settle and reset controls.",
  },
  {
    index: 9,
    num: "10",
    label: "Owner Command Center",
    phone: "08-call-staff",
    tablet: "11-owner",
    layout: "tablet",
    titleHtml: `The owner’s <em>desk.</em>`,
    body: "Today’s sales, order volume, open tabs, hourly peak chart, and open requests in one place.",
  },
  {
    index: 10,
    num: "11",
    label: "Live Orders",
    phone: "08-call-staff",
    tablet: "12-owner-live",
    layout: "tablet",
    titleHtml: `Every ticket, <em>searchable.</em>`,
    body: "Filter by status or payment state and print GST tax invoices in one click.",
  },
  {
    index: 11,
    num: "12",
    label: "Menu & Stock",
    phone: "08-call-staff",
    tablet: "13-owner-menu",
    layout: "tablet",
    titleHtml: `86 a dish in <em>one toggle.</em>`,
    body: "Add dishes, edit Half/Full pricing, and hide sold-out items across every guest phone instantly.",
  },
  {
    index: 12,
    num: "13",
    label: "Houseboat & Hotel Mode",
    phone: "14-houseboat-hub",
    tablet: "13-owner-menu",
    layout: "phone",
    titleHtml: `Tables and rooms, <em>one system.</em>`,
    body: "Switch between restaurant tables and boutique hotel or houseboat rooms with concierge service and room folio billing.",
  },
];

/** Camera / device pose keyframes per chapter (world units). */
export function poseForChapter(ch, widthRatio = 1) {
  const narrow = widthRatio < 0.85;
  const base = {
    camPos: newVec(0, 0.35, narrow ? 6.2 : 5.4),
    camTarget: newVec(0, 0.1, 0),
    phonePos: newVec(0, 0.05, 0),
    phoneRot: newVec(-0.08, 0.18, 0.04),
    phoneScale: 1,
    tabletPos: newVec(2.8, 0.2, -0.4),
    tabletRot: newVec(-0.35, -0.2, 0),
    tabletScale: 0.001,
    phoneOpacity: 1,
    tabletOpacity: 0,
  };

  switch (ch.layout) {
    case "phone":
      return {
        ...base,
        phonePos: newVec(narrow ? 0 : 0.85, 0.05, 0.15),
        phoneRot: newVec(-0.1, -0.22, 0.03),
        tabletScale: 0.001,
        tabletOpacity: 0,
      };
    case "both":
      return {
        ...base,
        camPos: newVec(0, 0.45, narrow ? 6.8 : 5.8),
        phonePos: newVec(narrow ? -0.85 : -1.35, -0.05, 0.35),
        phoneRot: newVec(-0.12, 0.35, -0.04),
        phoneScale: narrow ? 0.88 : 1,
        tabletPos: newVec(narrow ? 0.7 : 1.15, 0.15, -0.15),
        tabletRot: newVec(-0.28, -0.25, 0.02),
        tabletScale: narrow ? 0.82 : 0.95,
        tabletOpacity: 1,
      };
    case "tablet":
      return {
        ...base,
        camPos: newVec(0.2, 0.4, narrow ? 6.4 : 5.5),
        phonePos: newVec(narrow ? -1.6 : -2.1, -0.35, 0.2),
        phoneRot: newVec(-0.2, 0.5, -0.08),
        phoneScale: 0.72,
        phoneOpacity: 0.55,
        tabletPos: newVec(narrow ? 0.15 : 0.35, 0.12, 0.05),
        tabletRot: newVec(-0.22, -0.12, 0.01),
        tabletScale: narrow ? 0.9 : 1.05,
        tabletOpacity: 1,
      };
    default:
      return base;
  }
}

export function heroPose(widthRatio = 1) {
  const narrow = widthRatio < 0.85;
  return {
    camPos: newVec(0.15, 0.55, narrow ? 5.8 : 5.0),
    camTarget: newVec(0, 0.15, 0),
    phonePos: newVec(narrow ? -0.15 : -0.55, 0.15, 0.4),
    phoneRot: newVec(-0.18, 0.42, 0.08),
    phoneScale: narrow ? 1.05 : 1.15,
    tabletPos: newVec(narrow ? 0.55 : 1.05, -0.05, -0.35),
    tabletRot: newVec(-0.45, -0.35, 0.06),
    tabletScale: narrow ? 0.78 : 0.92,
    phoneOpacity: 1,
    tabletOpacity: 1,
  };
}

function newVec(x, y, z) {
  return { x, y, z };
}

export function lerpPose(a, b, t) {
  const l = (x, y) => x + (y - x) * t;
  const lv = (va, vb) => ({
    x: l(va.x, vb.x),
    y: l(va.y, vb.y),
    z: l(va.z, vb.z),
  });
  return {
    camPos: lv(a.camPos, b.camPos),
    camTarget: lv(a.camTarget, b.camTarget),
    phonePos: lv(a.phonePos, b.phonePos),
    phoneRot: lv(a.phoneRot, b.phoneRot),
    phoneScale: l(a.phoneScale, b.phoneScale),
    tabletPos: lv(a.tabletPos, b.tabletPos),
    tabletRot: lv(a.tabletRot, b.tabletRot),
    tabletScale: l(a.tabletScale, b.tabletScale),
    phoneOpacity: l(a.phoneOpacity, b.phoneOpacity),
    tabletOpacity: l(a.tabletOpacity, b.tabletOpacity),
  };
}

export function screenUrl(key) {
  return `/assets/screens/${key}.webp`;
}
