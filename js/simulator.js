(() => {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  // =========================================================================
  // 1. Live Check MacBook Interactive Flow Simulator (Guest → KDS → Staff → Owner)
  // =========================================================================
  const MENU = [
    { id: "kahwa", name: "Saffron Kahwa", price: 90, type: "bar", veg: true },
    { id: "dum", name: "Dum Aloo Kashmiri", price: 150, type: "kitchen", veg: true },
    { id: "girda", name: "Girda Basket", price: 60, type: "kitchen", veg: true },
    { id: "noon", name: "Noon Chai", price: 80, type: "bar", veg: true },
  ];

  const simBody = document.getElementById("sim-body");
  const simTabs = Array.from(document.querySelectorAll("[data-sim-tab]"));
  const simResetBtn = document.getElementById("sim-reset");
  const railSteps = Array.from(document.querySelectorAll("#sim-rail [data-step]"));

  const initialState = () => ({
    activeTab: "guest",
    cart: { kahwa: 1, dum: 1 },
    paymentMethod: "upi",
    order: null, // { number, items, subtotal, cgst, sgst, total, status, paymentStatus, paymentMethod, verifyPending }
    kdsFilter: "all",
    staffTab: "service",
    ownerSales: 23944,
    ownerUpi: 12840,
    ownerOrders: 25,
    settledOnce: false,
    unread: { guest: false, kds: false, staff: false, owner: false },
  });

  let state = initialState();

  const inr = (n) => `₹${Math.round(n).toLocaleString("en-IN")}`;
  const computeBill = (cart) => {
    const items = MENU.filter((m) => (cart[m.id] || 0) > 0).map((m) => ({
      ...m,
      qty: cart[m.id],
    }));
    const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
    const cgst = Math.ceil(subtotal * 0.025);
    const sgst = Math.floor(subtotal * 0.025);
    return { items, subtotal, cgst, sgst, total: subtotal + cgst + sgst };
  };

  function setTab(tab) {
    state.activeTab = tab;
    state.unread[tab] = false;
    renderSim();
  }

  function ping(tab) {
    if (state.activeTab !== tab) state.unread[tab] = true;
  }

  function syncChrome() {
    simTabs.forEach((btn) => {
      const t = btn.dataset.simTab;
      const active = t === state.activeTab;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
      const dot = document.getElementById(`dot-${t}`);
      if (dot) dot.hidden = !state.unread[t];
    });

    const stepDone = {
      order: Boolean(state.order),
      kds: Boolean(state.order && (state.order.status === "ready" || state.order.status === "served" || state.order.settled)),
      staff: Boolean(state.order && state.order.paymentStatus === "paid" && (state.order.status === "served" || state.order.settled)),
      owner: Boolean(state.settledOnce),
    };
    railSteps.forEach((el) => {
      el.classList.toggle("is-done", Boolean(stepDone[el.dataset.step]));
    });
  }

  function renderGuest() {
    if (state.order && state.order.settled) {
      return `
        <div class="sim-center">
          <p class="sim-pill sim-pill-ok">Bill settled &amp; table reset</p>
          <h3>Thank you for visiting Chinar Brew.</h3>
          <p class="sim-muted">No “0 orders &amp; combined bill” clutter — guests go straight to a Google review prompt.</p>
          <div class="sim-actions">
            <button type="button" class="sim-btn sim-btn-lake" data-action="go-owner">See updated Owner Z-Report →</button>
            <button type="button" class="sim-btn sim-btn-ghost" data-action="reset">Start a new order</button>
          </div>
        </div>
      `;
    }

    if (state.order) {
      const o = state.order;
      const stages = ["received", "preparing", "ready", "served"];
      const idx = stages.indexOf(o.status);
      return `
        <div class="sim-grid-2">
          <div class="sim-panel">
            <div class="sim-row-between">
              <span class="sim-mono">ORDER #${o.number} · Table T-04</span>
              <span class="sim-pill ${o.paymentStatus === "paid" ? "sim-pill-ok" : "sim-pill-warn"}">
                ${o.paymentStatus === "paid" ? "Paid" : o.verifyPending ? "Verification pending" : "Unpaid"}
              </span>
            </div>
            <div class="sim-steps">
              ${["Placed", "Preparing", "Ready", "Served"]
                .map((lbl, i) => `<span class="sim-step ${i <= idx ? "is-on" : ""}">${lbl}</span>`)
                .join("")}
            </div>
            <ul class="sim-lines">
              ${o.items.map((i) => `<li><span>${i.qty}× ${i.name}</span><span>${inr(i.qty * i.price)}</span></li>`).join("")}
            </ul>
            <div class="sim-total"><span>Total (incl. GST)</span><strong>${inr(o.total)}</strong></div>
          </div>

          <div class="sim-panel">
            <p class="sim-label">Direct UPI App Redirect</p>
            <p class="sim-muted">Zero gateway commission. Opens the guest’s installed app with amount locked.</p>
            <div class="sim-upi-grid">
              <button type="button" class="sim-upi-btn" data-action="paid-alert">Google Pay</button>
              <button type="button" class="sim-upi-btn is-phonepe" data-action="paid-alert">PhonePe</button>
              <button type="button" class="sim-upi-btn is-paytm" data-action="paid-alert">Paytm</button>
              <button type="button" class="sim-upi-btn is-outline" data-action="paid-alert">Other UPI</button>
            </div>
            <button type="button" class="sim-btn sim-btn-zafran sim-full" data-action="paid-alert" ${o.paymentStatus === "paid" ? "disabled" : ""}>
              ${o.paymentStatus === "paid" ? "Payment verified by staff ✓" : o.verifyPending ? "Alert sent to Staff → Open Staff tab" : "I have paid (send Staff alert)"}
            </button>
            <button type="button" class="sim-btn sim-btn-ghost sim-full" data-action="go-kds">Jump to KDS tab →</button>
          </div>
        </div>
      `;
    }

    const bill = computeBill(state.cart);
    return `
      <div class="sim-grid-2">
        <div class="sim-panel">
          <div class="sim-row-between">
            <span class="sim-mono">Table T-04 · Chinar Brew</span>
            <span class="sim-pill">Guest Menu</span>
          </div>
          <ul class="sim-menu-list">
            ${MENU.map((m) => {
              const q = state.cart[m.id] || 0;
              return `
                <li>
                  <div>
                    <strong>${m.name}</strong>
                    <span class="sim-sub">${m.type === "bar" ? "Bar" : "Kitchen"} · ${inr(m.price)}</span>
                  </div>
                  <div class="sim-qty">
                    <button type="button" data-action="dec" data-id="${m.id}" aria-label="Remove ${m.name}">−</button>
                    <span>${q}</span>
                    <button type="button" data-action="inc" data-id="${m.id}" aria-label="Add ${m.name}">+</button>
                  </div>
                </li>
              `;
            }).join("")}
          </ul>
        </div>

        <div class="sim-panel">
          <p class="sim-label">Checkout · Server GST</p>
          <dl class="sim-dl">
            <div><dt>Subtotal</dt><dd>${inr(bill.subtotal)}</dd></div>
            <div><dt>CGST 2.5%</dt><dd>${inr(bill.cgst)}</dd></div>
            <div><dt>SGST 2.5%</dt><dd>${inr(bill.sgst)}</dd></div>
            <div class="is-total"><dt>Total</dt><dd>${inr(bill.total)}</dd></div>
          </dl>
          <div class="sim-pay-modes">
            ${[
              ["upi", "UPI app"],
              ["card_machine", "Table QR"],
              ["cash", "At counter"],
            ]
              .map(
                ([id, lbl]) => `
                <button type="button" class="sim-chip ${state.paymentMethod === id ? "is-active" : ""}" data-action="paymode" data-mode="${id}">${lbl}</button>
              `,
              )
              .join("")}
          </div>
          <button type="button" class="sim-btn sim-btn-zafran sim-full" data-action="place" ${bill.items.length === 0 ? "disabled" : ""}>
            Place order #1026 · ${inr(bill.total)}
          </button>
        </div>
      </div>
    `;
  }

  function renderKds() {
    const o = state.order && !state.order.settled ? state.order : null;
    const filteredItems = o
      ? o.items.filter((i) => state.kdsFilter === "all" || i.type === state.kdsFilter)
      : [];

    return `
      <div class="sim-kds">
        <div class="sim-row-between">
          <span class="sim-mono">KDS · Expo Pass</span>
          <div class="sim-filter">
            ${[
              ["all", "All"],
              ["kitchen", "Kitchen"],
              ["bar", "Bar & Drinks"],
            ]
              .map(
                ([id, lbl]) => `
                <button type="button" class="sim-chip-dark ${state.kdsFilter === id ? "is-active" : ""}" data-action="kds-filter" data-filter="${id}">${lbl}</button>
              `,
              )
              .join("")}
          </div>
        </div>

        ${
          !o
            ? `<div class="sim-center sim-center-dark"><p class="sim-muted-dark">No active ticket. Place Order #1026 in the Guest tab first.</p><button type="button" class="sim-btn sim-btn-zafran" data-action="go-guest">Open Guest tab</button></div>`
            : filteredItems.length === 0
              ? `<div class="sim-center sim-center-dark"><p class="sim-muted-dark">No ${state.kdsFilter === "bar" ? "drink" : "food"} items on #${o.number}.</p></div>`
              : `
                <div class="sim-kds-cols">
                  ${["received", "preparing", "ready"]
                    .map((col) => {
                      const title = col === "received" ? "New" : col === "preparing" ? "Preparing" : "Ready";
                      const here = o.status === col;
                      return `
                        <div class="sim-kds-col">
                          <p class="sim-kds-title">${title} <span>${here ? 1 : 0}</span></p>
                          ${
                            here
                              ? `
                                <article class="sim-ticket">
                                  <div class="sim-row-between">
                                    <strong>T·T-04</strong>
                                    <span class="sim-mono">#${o.number}</span>
                                  </div>
                                  <ul>
                                    ${filteredItems.map((i) => `<li>${i.qty}× ${i.name}</li>`).join("")}
                                  </ul>
                                  ${
                                    col === "received"
                                      ? `<button type="button" class="sim-btn sim-btn-zafran sim-full" data-action="kds-prep">Start Preparing →</button>`
                                      : col === "preparing"
                                        ? `<button type="button" class="sim-btn sim-btn-ok sim-full" data-action="kds-ready">Mark Ready ✓</button>`
                                        : `<p class="sim-ready-note">Waiting for waiter pickup → Open Staff tab</p>`
                                  }
                                </article>
                              `
                              : `<p class="sim-empty-dark">—</p>`
                          }
                        </div>
                      `;
                    })
                    .join("")}
                </div>
              `
        }
      </div>
    `;
  }

  function renderStaff() {
    const o = state.order && !state.order.settled ? state.order : null;
    const reqCount = (o && o.verifyPending && o.paymentStatus !== "paid" ? 1 : 0) + (o && o.status === "ready" ? 1 : 0);
    const canSettle = Boolean(o && o.status === "served");

    return `
      <div>
        <div class="sim-row-between">
          <div class="sim-filter">
            <button type="button" class="sim-chip ${state.staffTab === "service" ? "is-active" : ""}" data-action="staff-tab" data-tab="service">
              Requests &amp; Ready (${reqCount})
            </button>
            <button type="button" class="sim-chip ${state.staffTab === "settle" ? "is-active" : ""}" data-action="staff-tab" data-tab="settle">
              Settle Bill (${o ? 1 : 0})
            </button>
          </div>
          <span class="sim-mono">2-section feed</span>
        </div>

        ${
          !o
            ? `<div class="sim-center"><p class="sim-muted">No open floor requests or bills right now.</p><button type="button" class="sim-btn sim-btn-zafran" data-action="go-guest">Open Guest tab</button></div>`
            : state.staffTab === "service"
              ? `
                <div class="sim-stack">
                  ${
                    o.verifyPending && o.paymentStatus !== "paid"
                      ? `
                        <article class="sim-alert-card">
                          <div>
                            <span class="sim-pill sim-pill-warn">Verify Payment · Table T-04</span>
                            <p><strong>UPI payment sent — verification pending (${inr(o.total)})</strong></p>
                          </div>
                          <button type="button" class="sim-btn sim-btn-zafran" data-action="staff-verify">Verify &amp; Mark Paid ✓</button>
                        </article>
                      `
                      : ""
                  }
                  ${
                    o.status === "ready"
                      ? `
                        <article class="sim-alert-card is-ok">
                          <div>
                            <span class="sim-pill sim-pill-ok">Ready on pass · #${o.number}</span>
                            <p><strong>${o.items.map((i) => `${i.qty}× ${i.name}`).join(", ")}</strong></p>
                          </div>
                          <button type="button" class="sim-btn sim-btn-lake" data-action="staff-serve">Mark Served →</button>
                        </article>
                      `
                      : ""
                  }
                  ${
                    reqCount === 0
                      ? `<div class="sim-center"><p class="sim-muted">All caught up. ${o.status === "served" ? "Order is served — switch to Settle Bill." : "Mark #1026 Ready in KDS or send UPI alert from Guest."}</p></div>`
                      : ""
                  }
                </div>
              `
              : `
                <div class="sim-stack">
                  <article class="sim-panel">
                    <div class="sim-row-between">
                      <div>
                        <strong>Table T-04</strong>
                        <span class="sim-pill ${o.paymentStatus === "paid" ? "sim-pill-ok" : "sim-pill-warn"}">
                          ${o.paymentStatus === "paid" ? "Paid" : "Unpaid"}
                        </span>
                        <span class="sim-pill">${o.status}</span>
                      </div>
                      <strong>${inr(o.total)}</strong>
                    </div>
                    <p class="sim-muted">
                      ${
                        canSettle
                          ? "All live orders served — Settle &amp; Reset is now unlocked."
                          : "Locked: serve all live orders before settling or resetting."
                      }
                    </p>
                    <div class="sim-actions">
                      <button type="button" class="sim-btn sim-btn-lake" data-action="staff-settle" ${canSettle ? "" : "disabled"}>
                        Settle &amp; Reset T-04
                      </button>
                      ${
                        !canSettle
                          ? `<button type="button" class="sim-btn sim-btn-ghost" data-action="go-kds">Finish in KDS →</button>`
                          : ""
                      }
                    </div>
                  </article>
                </div>
              `
        }
      </div>
    `;
  }

  function renderOwner() {
    return `
      <div class="sim-grid-2">
        <div class="sim-panel">
          <p class="sim-label">Owner Z-Report · Today</p>
          <div class="sim-kpis">
            <div><span>Today’s sales</span><strong>${inr(state.ownerSales)}</strong></div>
            <div><span>Orders</span><strong>${state.ownerOrders}</strong></div>
            <div><span>UPI total</span><strong>${inr(state.ownerUpi)}</strong></div>
            <div><span>Open tabs</span><strong>${state.order && !state.order.settled ? 1 : 0}</strong></div>
          </div>
          <p class="sim-muted">Updates automatically when Order #1026 is settled.</p>
        </div>
        <div class="sim-panel">
          <p class="sim-label">Top Sellers (Live)</p>
          <ul class="sim-lines">
            <li><span>Saffron Kahwa</span><span>${state.settledOnce ? "19×" : "18×"}</span></li>
            <li><span>Dum Aloo Kashmiri</span><span>${state.settledOnce ? "12×" : "11×"}</span></li>
            <li><span>Girda Basket</span><span>14×</span></li>
          </ul>
          <button type="button" class="sim-btn sim-btn-ghost sim-full" data-action="reset">Replay full flow</button>
        </div>
      </div>
    `;
  }

  function renderSim() {
    if (!simBody) return;
    if (state.activeTab === "guest") simBody.innerHTML = renderGuest();
    else if (state.activeTab === "kds") simBody.innerHTML = renderKds();
    else if (state.activeTab === "staff") simBody.innerHTML = renderStaff();
    else simBody.innerHTML = renderOwner();
    syncChrome();
  }

  simTabs.forEach((btn) => {
    btn.addEventListener("click", () => setTab(btn.dataset.simTab));
  });

  simResetBtn?.addEventListener("click", () => {
    state = initialState();
    renderSim();
  });

  simBody?.addEventListener("click", (e) => {
    const target = e.target.closest("[data-action]");
    if (!target) return;
    const action = target.dataset.action;

    if (action === "inc") {
      const id = target.dataset.id;
      state.cart[id] = (state.cart[id] || 0) + 1;
    } else if (action === "dec") {
      const id = target.dataset.id;
      state.cart[id] = Math.max(0, (state.cart[id] || 0) - 1);
    } else if (action === "paymode") {
      state.paymentMethod = target.dataset.mode;
    } else if (action === "place") {
      const bill = computeBill(state.cart);
      if (bill.items.length === 0) return;
      state.order = {
        number: 1026,
        ...bill,
        status: "received",
        paymentStatus: "pending",
        paymentMethod: state.paymentMethod,
        verifyPending: false,
        settled: false,
      };
      ping("kds");
    } else if (action === "paid-alert" && state.order) {
      state.order.verifyPending = true;
      ping("staff");
    } else if (action === "kds-filter") {
      state.kdsFilter = target.dataset.filter;
    } else if (action === "kds-prep" && state.order) {
      state.order.status = "preparing";
      ping("guest");
    } else if (action === "kds-ready" && state.order) {
      state.order.status = "ready";
      ping("staff");
      ping("guest");
    } else if (action === "staff-tab") {
      state.staffTab = target.dataset.tab;
    } else if (action === "staff-verify" && state.order) {
      state.order.paymentStatus = "paid";
      state.order.verifyPending = false;
      ping("guest");
    } else if (action === "staff-serve" && state.order) {
      state.order.status = "served";
      state.staffTab = "settle";
      ping("guest");
    } else if (action === "staff-settle" && state.order && state.order.status === "served") {
      state.order.paymentStatus = "paid";
      state.order.settled = true;
      if (!state.settledOnce) {
        state.ownerSales += state.order.total;
        state.ownerOrders += 1;
        if (state.order.paymentMethod === "upi") state.ownerUpi += state.order.total;
        state.settledOnce = true;
      }
      ping("owner");
      ping("guest");
      setTab("owner");
      return;
    } else if (action === "go-guest") {
      setTab("guest");
      return;
    } else if (action === "go-kds") {
      setTab("kds");
      return;
    } else if (action === "go-owner") {
      setTab("owner");
      return;
    } else if (action === "reset") {
      state = initialState();
    }
    renderSim();
  });

  renderSim();

  // =========================================================================
  // 2. Scroll-linked MacBook un-tilt (Invoicemon-style reveal)
  // =========================================================================
  const macbookWrap = document.getElementById("macbook-wrap");
  if (macbookWrap && !reduceMotion) {
    let macTick = false;
    const updateMacbook = () => {
      macTick = false;
      const rect = macbookWrap.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const progress = Math.min(1, Math.max(0, (vh - rect.top) / (vh * 0.65)));
      const eased = 1 - Math.pow(1 - progress, 3);
      const tilt = ((1 - eased) * 14).toFixed(2);
      const scale = (0.94 + eased * 0.06).toFixed(3);
      macbookWrap.style.transform = `perspective(1600px) rotateX(${tilt}deg) scale(${scale})`;
    };
    window.addEventListener("scroll", () => {
      if (!macTick) {
        macTick = true;
        requestAnimationFrame(updateMacbook);
      }
    }, { passive: true });
    updateMacbook();
  }

  // =========================================================================
  // 3. Velocity-reactive 3D Screen Reel (Sybiosme-style)
  // =========================================================================
  const reelViewport = document.getElementById("reel-viewport");
  const reelTrack = document.getElementById("reel-track");
  document.getElementById("reel-prev")?.addEventListener("click", () => {
    reelViewport?.scrollBy({ left: -420, behavior: reduceMotion ? "auto" : "smooth" });
  });
  document.getElementById("reel-next")?.addEventListener("click", () => {
    reelViewport?.scrollBy({ left: 420, behavior: reduceMotion ? "auto" : "smooth" });
  });
  if (reelViewport && reelTrack && !reduceMotion) {
    let lastLeft = reelViewport.scrollLeft;
    let timer = null;
    reelViewport.addEventListener("scroll", () => {
      const delta = reelViewport.scrollLeft - lastLeft;
      lastLeft = reelViewport.scrollLeft;
      const skew = Math.max(-5, Math.min(5, -delta * 0.08));
      reelTrack.style.transform = `skewX(${skew.toFixed(2)}deg)`;
      clearTimeout(timer);
      timer = setTimeout(() => {
        reelTrack.style.transform = "skewX(0deg)";
      }, 120);
    }, { passive: true });
  }

  // =========================================================================
  // 4. Key-tag tilt, CTA magnet & staggered reveals
  // =========================================================================
  if (!reduceMotion && finePointer) {
    const keyTag = document.querySelector(".key-tag");
    if (keyTag) {
      keyTag.addEventListener("pointermove", (e) => {
        const rect = keyTag.getBoundingClientRect();
        const px = (e.clientX - rect.left) / rect.width;
        const py = (e.clientY - rect.top) / rect.height;
        keyTag.style.setProperty("--tag-ry", `${((px - 0.5) * 20).toFixed(2)}deg`);
        keyTag.style.setProperty("--tag-rx", `${((0.5 - py) * 16).toFixed(2)}deg`);
        keyTag.style.setProperty("--gx", `${(px * 100).toFixed(1)}%`);
        keyTag.style.setProperty("--gy", `${(py * 100).toFixed(1)}%`);
        keyTag.style.setProperty("--glare-op", "1");
      });
      keyTag.addEventListener("pointerleave", () => {
        keyTag.style.setProperty("--tag-ry", "0deg");
        keyTag.style.setProperty("--tag-rx", "0deg");
        keyTag.style.setProperty("--glare-op", "0");
      });
    }

    document.querySelectorAll(".btn-zafran").forEach((btn) => {
      btn.addEventListener("pointermove", (e) => {
        const rect = btn.getBoundingClientRect();
        const dx = ((e.clientX - rect.left) / rect.width - 0.5) * 8;
        const dy = ((e.clientY - rect.top) / rect.height - 0.5) * 6;
        btn.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
      });
      btn.addEventListener("pointerleave", () => {
        btn.style.transform = "";
      });
    });
  }

  const reveals = Array.from(document.querySelectorAll(".reveal"));
  if (!reduceMotion && "IntersectionObserver" in window) {
    reveals.forEach((el, idx) => el.style.setProperty("--reveal-delay", `${(idx % 6) * 55}ms`));
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.14 });
    reveals.forEach((el) => io.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add("is-visible"));
  }

  // =========================================================================
  // 5. Request a demo form (with DPDP consent check)
  // =========================================================================
  const form = document.getElementById("demo-form");
  const doneBox = document.getElementById("form-done");
  const doneSummary = document.getElementById("done-summary");
  const errorEl = document.getElementById("form-error");
  const copyBtn = document.getElementById("copy-request");
  const resetBtn = document.getElementById("reset-form");
  let lastSummary = "";

  form?.addEventListener("submit", (e) => {
    e.preventDefault();
    const data = new FormData(form);
    const name = String(data.get("name") || "").trim();
    const business = String(data.get("business") || "").trim();
    const type = String(data.get("type") || "Café");
    const phone = String(data.get("phone") || "").trim();
    const consent = data.get("consent") === "on";

    if (!name || !business || !phone) {
      if (errorEl) {
        errorEl.textContent = "Please enter your name, business name, and phone or WhatsApp number.";
        errorEl.hidden = false;
      }
      return;
    }
    if (!consent) {
      if (errorEl) {
        errorEl.textContent = "Please tick the consent box to submit your demo request.";
        errorEl.hidden = false;
      }
      return;
    }
    if (errorEl) errorEl.hidden = true;
    lastSummary = `Name: ${name}\nBusiness: ${business}\nType: ${type}\nPhone/WhatsApp: ${phone}`;
    if (doneSummary) doneSummary.textContent = lastSummary;
    form.hidden = true;
    if (doneBox) doneBox.hidden = false;
  });

  copyBtn?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(lastSummary);
      copyBtn.textContent = "Copied";
      setTimeout(() => { copyBtn.textContent = "Copy details"; }, 1800);
    } catch {
      copyBtn.textContent = "Copy failed";
    }
  });

  resetBtn?.addEventListener("click", () => {
    form?.reset();
    if (doneBox) doneBox.hidden = true;
    if (form) form.hidden = false;
  });
})();
