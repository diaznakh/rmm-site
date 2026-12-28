/** Live ticket simulator — preserved behaviour, dark-mode ready. */
export function initSimulator({ onPulse } = {}) {
  const STAGES = ["received", "preparing", "ready", "served"];
  const LABELS = {
    received: "Received",
    preparing: "Preparing",
    ready: "Ready",
    served: "Served",
  };
  const ALLOWED_TABLES = new Set(["T-04", "T-08", "R-102", "HB-02"]);
  const ALLOWED_MENU = new Map([
    ["Kashmiri Kahwa", 240],
    ["Rogan Josh Bowl", 580],
    ["Truffle Garlic Naan", 220],
    ["Saffron Phirni", 290],
    ["Yakhni Pulao", 460],
    ["Wazwan Tasting Tray", 1250],
  ]);
  const MAX_ACTIVE_ORDERS = 8;
  const MAX_TOTAL_ORDERS = 20;
  const MAX_CART_QTY = 30;
  const SAMPLE_COOLDOWN_MS = 1200;
  const SEND_COOLDOWN_MS = 800;
  const STAFF_COOLDOWN_MS = 3000;

  const escapeHtml = (val) =>
    String(val).replace(
      /[&<>"']/g,
      (ch) =>
        ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
          ch
        ]
    );
  const fmt = (n) => "₹" + Number(n || 0).toLocaleString("en-IN");
  const seedOrders = () => [
    {
      num: 1026,
      table: "T-04",
      items: [
        { name: "Kashmiri Kahwa", price: 240, qty: 1 },
        { name: "Truffle Garlic Naan", price: 220, qty: 1 },
      ],
      total: 460,
      status: "preparing",
      time: "Live",
    },
  ];

  let table = "T-04";
  let cart = [];
  let orders = seedOrders();
  let nextNum = 1027;
  let sales = 460;
  let lastNewNum = null;
  let soundOn = false;
  let audioCtx = null;
  let lastSampleAt = 0;
  let lastSendAt = 0;
  let lastStaffAt = 0;
  let lastChimeAt = 0;

  const cartEl = document.getElementById("cart-items");
  const totalEl = document.getElementById("cart-total");
  const sendBtn = document.getElementById("send-order");
  const kdsEl = document.getElementById("kds-board");
  const sampleBtn = document.getElementById("fire-sample");
  const callStaffBtn = document.getElementById("call-staff-btn");
  const toastEl = document.getElementById("staff-toast");
  const soundBtn = document.getElementById("sound-toggle");
  if (!cartEl || !kdsEl) return;

  const playChime = (freq = 660) => {
    if (!soundOn) return;
    const nowMs = Date.now();
    if (nowMs - lastChimeAt < 180) return;
    lastChimeAt = nowMs;
    try {
      audioCtx =
        audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(freq, audioCtx.currentTime);
      o.frequency.exponentialRampToValueAtTime(
        freq * 1.25,
        audioCtx.currentTime + 0.09
      );
      g.gain.setValueAtTime(0.06, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.28);
      o.connect(g).connect(audioCtx.destination);
      o.start();
      o.stop(audioCtx.currentTime + 0.3);
    } catch {
      /* ignore */
    }
  };

  let toastTimer;
  function showFeedNotice(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 3200);
  }

  function addOrder(orderTable, items, pulseOrigin) {
    const safeTable = ALLOWED_TABLES.has(orderTable) ? orderTable : "T-04";
    const activeCount = orders.filter((o) => o.status !== "served").length;
    if (activeCount >= MAX_ACTIVE_ORDERS) {
      showFeedNotice(
        `Demo queue full (${MAX_ACTIVE_ORDERS} active max) — advance or reset tickets.`
      );
      return false;
    }
    const safeItems = items
      .filter(
        (x) =>
          ALLOWED_MENU.has(x.name) &&
          Number.isInteger(x.qty) &&
          x.qty >= 1 &&
          x.qty <= 20
      )
      .map((x) => ({
        name: x.name,
        price: ALLOWED_MENU.get(x.name),
        qty: x.qty,
      }));
    if (!safeItems.length) return false;
    const total = safeItems.reduce((a, b) => a + b.price * b.qty, 0);
    lastNewNum = nextNum;
    orders.unshift({
      num: nextNum++,
      table: safeTable,
      items: safeItems,
      total,
      status: "received",
      time: new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
    });
    if (orders.length > MAX_TOTAL_ORDERS) orders.length = MAX_TOTAL_ORDERS;
    sales += total;
    renderKds();
    onPulse?.(pulseOrigin, kdsEl);
    playChime(720);
    return true;
  }

  soundBtn?.addEventListener("click", () => {
    soundOn = !soundOn;
    soundBtn.textContent = soundOn ? "Chime: On" : "Chime: Off";
    if (soundOn) playChime(587);
  });

  document.querySelectorAll("#table-row .chip").forEach((c) =>
    c.addEventListener("click", () => {
      const nextTable = c.dataset.table;
      if (!ALLOWED_TABLES.has(nextTable)) return;
      document
        .querySelectorAll("#table-row .chip")
        .forEach((x) => x.classList.remove("active"));
      c.classList.add("active");
      table = nextTable;
    })
  );

  function renderCart() {
    if (!cart.length) {
      cartEl.textContent = "Empty cart — tap any dish above.";
      totalEl.textContent = "₹0";
      sendBtn.disabled = true;
      return;
    }
    const sum = cart.reduce((a, b) => a + b.price * b.qty, 0);
    cartEl.innerHTML = cart
      .map(
        (it, i) =>
          `<div class="cart-row"><span>${escapeHtml(it.name)} <em>×${Number(it.qty)}</em></span><span class="cart-row-actions"><span class="cart-price">${escapeHtml(fmt(it.price * it.qty))}</span><button data-dec="${i}" type="button" aria-label="Remove one">−</button></span></div>`
      )
      .join("");
    totalEl.textContent = fmt(sum);
    sendBtn.disabled = false;
    cartEl.querySelectorAll("[data-dec]").forEach((b) =>
      b.addEventListener("click", () => {
        const i = Number(b.dataset.dec);
        if (!Number.isInteger(i) || i < 0 || i >= cart.length) return;
        if (cart[i].qty > 1) cart[i].qty--;
        else cart.splice(i, 1);
        renderCart();
      })
    );
  }

  document.querySelectorAll("#menu-grid .dish-btn").forEach((b) =>
    b.addEventListener("click", () => {
      const name = b.dataset.name;
      if (!ALLOWED_MENU.has(name)) return;
      const totalQty = cart.reduce((sum, x) => sum + x.qty, 0);
      if (totalQty >= MAX_CART_QTY) {
        showFeedNotice(`Cart limit reached (${MAX_CART_QTY} items max in demo).`);
        return;
      }
      const price = ALLOWED_MENU.get(name);
      const found = cart.find((x) => x.name === name);
      if (found) {
        if (found.qty < 20) found.qty++;
      } else cart.push({ name, price, qty: 1 });
      renderCart();
    })
  );

  document.getElementById("clear-cart")?.addEventListener("click", () => {
    cart = [];
    renderCart();
  });

  document.getElementById("reset-sim")?.addEventListener("click", () => {
    cart = [];
    orders = seedOrders();
    nextNum = 1027;
    sales = 460;
    lastNewNum = null;
    lastSampleAt = 0;
    lastSendAt = 0;
    lastStaffAt = 0;
    if (sampleBtn) sampleBtn.disabled = false;
    if (callStaffBtn) callStaffBtn.disabled = false;
    toastEl.classList.remove("show");
    renderCart();
    renderKds();
  });

  sampleBtn?.addEventListener("click", () => {
    const nowMs = Date.now();
    if (nowMs - lastSampleAt < SAMPLE_COOLDOWN_MS) return;
    const samples = [
      {
        table: "R-102",
        items: [
          { name: "Yakhni Pulao", qty: 1 },
          { name: "Saffron Phirni", qty: 1 },
        ],
      },
      { table: "HB-02", items: [{ name: "Wazwan Tasting Tray", qty: 1 }] },
      {
        table: "T-08",
        items: [
          { name: "Rogan Josh Bowl", qty: 1 },
          { name: "Kashmiri Kahwa", qty: 2 },
        ],
      },
    ];
    const pick = samples[nextNum % samples.length];
    if (!addOrder(pick.table, pick.items, sampleBtn)) return;
    lastSampleAt = nowMs;
    sampleBtn.disabled = true;
    sampleBtn.textContent = "Dispatched ✓";
    setTimeout(() => {
      sampleBtn.disabled = false;
      sampleBtn.textContent = "Fire sample order";
    }, SAMPLE_COOLDOWN_MS);
  });

  callStaffBtn?.addEventListener("click", () => {
    const nowMs = Date.now();
    if (nowMs - lastStaffAt < STAFF_COOLDOWN_MS) return;
    lastStaffAt = nowMs;
    showFeedNotice(`Floor feed alert sent for ${table} · waiter notified`);
    playChime(523);
    callStaffBtn.disabled = true;
    setTimeout(() => {
      callStaffBtn.disabled = false;
    }, STAFF_COOLDOWN_MS);
  });

  function renderKds() {
    const act = orders.filter((o) => o.status !== "served").length;
    const srv = orders.filter((o) => o.status === "served").length;
    document.getElementById("kds-count").textContent = `${act} active`;
    document.getElementById("kpi-active").textContent = String(act);
    document.getElementById("kpi-served").textContent = String(srv);
    document.getElementById("kpi-sales").textContent = fmt(sales);
    const heroCount = document.getElementById("hero-queue-count");
    if (heroCount) heroCount.textContent = String(Math.max(3, act));
    if (!orders.length) {
      kdsEl.innerHTML = `<div class="kds-empty">No tickets yet. Build an order on the left and press <strong>Send to Kitchen →</strong>.</div>`;
      return;
    }
    kdsEl.innerHTML = orders
      .map((o) => {
        const next = STAGES[STAGES.indexOf(o.status) + 1];
        const cls =
          o.status === "ready"
            ? "tag-gold"
            : o.status === "preparing"
              ? "tag-warn"
              : o.status === "served"
                ? "tag-ok"
                : "";
        const fresh = o.num === lastNewNum ? " is-new" : "";
        const itemsStr = o.items
          .map((x) => `${Number(x.qty)}× ${escapeHtml(x.name)}`)
          .join(" · ");
        return `<div class="ticket status-${escapeHtml(o.status)}${fresh}"><div class="ticket-top"><div class="ticket-meta"><strong>#${Number(o.num)}</strong><span class="ticket-table">${escapeHtml(o.table)}</span><span class="ticket-time">${escapeHtml(o.time)}</span></div><span class="status-tag ${cls}">${escapeHtml(LABELS[o.status])}</span></div><div class="ticket-items">${itemsStr}</div><div class="ticket-foot"><span class="ticket-price">${escapeHtml(fmt(o.total))}</span>${next ? `<button class="ghost-sm" data-adv="${Number(o.num)}" type="button">Mark ${escapeHtml(LABELS[next])} →</button>` : `<span class="ticket-done">Completed</span>`}</div></div>`;
      })
      .join("");
    lastNewNum = null;
    kdsEl.querySelectorAll("[data-adv]").forEach((b) =>
      b.addEventListener("click", () => {
        const o = orders.find((x) => x.num === Number(b.dataset.adv));
        if (!o) return;
        const n = STAGES[STAGES.indexOf(o.status) + 1];
        if (n) {
          o.status = n;
          playChime(n === "ready" ? 784 : 620);
          renderKds();
        }
      })
    );
  }

  sendBtn?.addEventListener("click", () => {
    const nowMs = Date.now();
    if (!cart.length || nowMs - lastSendAt < SEND_COOLDOWN_MS) return;
    if (!addOrder(table, cart, sendBtn)) return;
    lastSendAt = nowMs;
    cart = [];
    renderCart();
  });

  renderKds();
}
