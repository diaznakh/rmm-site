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

/**
 * Camera / device pose keyframes.
 * Devices stay centre-right so left copy column never overlaps.
 */
export function poseForChapter(ch, widthRatio = 1) {
  const narrow = widthRatio < 0.85;
  const base = {
    camPos: newVec(0.55, 0.55, narrow ? 5.6 : 4.9),
    camTarget: newVec(1.05, 0.15, 0),
    phonePos: newVec(1.15, 0.12, 0.2),
    phoneRot: newVec(-0.12, -0.28, 0.02),
    phoneScale: 1,
    tabletPos: newVec(2.6, 0.2, -0.3),
    tabletRot: newVec(-0.3, -0.18, 0),
    tabletScale: 0.001,
    phoneOpacity: 1,
    tabletOpacity: 0,
    coreOpacity: 0,
  };

  // Ch.13 houseboat — wider water vista, phone returns
  if (ch.index === 12) {
    return {
      ...base,
      camPos: newVec(0.2, 0.72, narrow ? 6.4 : 5.8),
      camTarget: newVec(1.1, 0.05, 0),
      phonePos: newVec(narrow ? 0.5 : 1.2, 0.05, 0.2),
      phoneRot: newVec(-0.08, -0.28, 0.02),
      phoneScale: narrow ? 0.9 : 1.0,
      tabletScale: 0.001,
      tabletOpacity: 0,
    };
  }

  switch (ch.layout) {
    case "phone":
      return {
        ...base,
        // Upper-right 60% — leave left caption column open
        phonePos: newVec(narrow ? 0.65 : 1.35, 0.12, 0.25),
        phoneRot: newVec(-0.1, -0.32, 0.03),
        phoneScale: narrow ? 0.9 : 1.0,
        tabletScale: 0.001,
        tabletOpacity: 0,
      };
    case "both":
      return {
        ...base,
        // Pull back to frame phone (left-centre) + KDS tablet (right-centre)
        camPos: newVec(0.15, 0.7, narrow ? 6.6 : 5.9),
        camTarget: newVec(0.95, 0.15, 0),
        phonePos: newVec(narrow ? -0.05 : 0.15, -0.05, 0.55),
        phoneRot: newVec(-0.12, 0.38, -0.04),
        phoneScale: narrow ? 0.72 : 0.82,
        tabletPos: newVec(narrow ? 1.05 : 1.45, 0.28, -0.15),
        tabletRot: newVec(-0.38, -0.42, 0.04),
        tabletScale: narrow ? 0.82 : 0.95,
        tabletOpacity: 1,
      };
    case "tablet":
      return {
        ...base,
        camPos: newVec(0.55, 0.52, narrow ? 5.8 : 5.1),
        camTarget: newVec(1.35, 0.16, 0),
        // Phone glides off / fades — tablet takes centre-right
        phonePos: newVec(narrow ? -1.2 : -0.85, -0.4, 0.2),
        phoneRot: newVec(-0.2, 0.55, -0.08),
        phoneScale: 0.001,
        phoneOpacity: 0,
        tabletPos: newVec(narrow ? 0.95 : 1.35, 0.16, 0.05),
        tabletRot: newVec(-0.22, -0.18, 0.01),
        tabletScale: narrow ? 0.9 : 1.02,
        tabletOpacity: 1,
      };
    default:
      return base;
  }
}

export function heroPose(widthRatio = 1) {
  const narrow = widthRatio < 0.85;
  return {
    // Low over water, looking slightly up at centre-right core
    camPos: newVec(narrow ? 0.05 : 0.1, 0.48, narrow ? 5.6 : 5.15),
    camTarget: newVec(narrow ? 1.55 : 1.85, 0.22, 0),
    // Devices hidden — sculptural core is the hero focal
    phonePos: newVec(2.8, 0.2, -0.5),
    phoneRot: newVec(-0.2, -0.3, 0),
    phoneScale: 0.001,
    tabletPos: newVec(3.4, 0.2, -0.8),
    tabletRot: newVec(-0.3, -0.2, 0),
    tabletScale: 0.001,
    phoneOpacity: 0,
    tabletOpacity: 0,
    coreOpacity: 1,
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
    phoneOpacity: l(a.phoneOpacity ?? 1, b.phoneOpacity ?? 1),
    tabletOpacity: l(a.tabletOpacity ?? 1, b.tabletOpacity ?? 1),
    coreOpacity: l(a.coreOpacity ?? 0, b.coreOpacity ?? 0),
  };
}

export function screenUrl(key) {
  return `/assets/screens/${key}.webp`;
}
