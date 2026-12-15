"use strict";
const mode = document.body.dataset.dashboard;
const content = document.querySelector("#content"),
  stats = document.querySelector("#stats"),
  toolbar = document.querySelector("#toolbar"),
  message = document.querySelector("#message");
const esc = (x) =>
  String(x ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const money = (p) =>
  "৳" +
  (Number(p) / 100).toLocaleString("en-BD", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
let products = [],
  apps = [],
  sellers = [],
  store = null,
  overviewData = null,
  view = "overview",
  insightData = null,
  rangeDays = 30,
  inboxConversations = [],
  inboxInitialized = false,
  inboxPolling = false,
  soundEnabled = localStorage.getItem("bongora-dashboard-message-sound") === "on",
  audioContext = null;
async function api(url, method = "GET", data) {
  const r = await fetch(url, {
    method,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    ...(data !== undefined ? { body: JSON.stringify(data) } : {}),
  });
  const j = await r.json();
  if (!r.ok) throw Error(j.error || "Request failed");
  return j;
}
function alertText(t) {
  message.textContent = t;
}
function drawStats() {
  const summary = insightData?.summary || {};
  const previous = insightData?.previous || {};
  const salesChange = changeText(
    summary.sales_paisa,
    previous.sales_paisa,
    "sales",
  );
  const cards = [
    [
      "Net merchandise sales",
      money(summary.sales_paisa || 0),
      "Excludes shipping and cancelled items; recorded refunds are deducted.",
      salesChange,
    ],
    [
      "Orders placed",
      Number(summary.orders || 0).toLocaleString(),
      `Compared with the previous ${rangeDays}-day period.`,
      changeText(summary.orders, previous.orders, "orders"),
    ],
    [
      "Average order value",
      money(summary.average_order_paisa || 0),
      "Net merchandise sales per non-cancelled order.",
      "",
    ],
    [
      "COD collected (recorded)",
      money(summary.collected_paisa || 0),
      "Gross posted collections; recorded refunds are shown separately.",
      "",
    ],
  ];
  stats.innerHTML = cards
    .map(
      ([name, value, note, change], index) =>
        `<div class="stat insight-stat" data-kpi-index="${index}"><span class="label">${esc(name)}</span><strong aria-live="off" data-count-value="${Number((index === 0 ? summary.sales_paisa : index === 1 ? summary.orders : index === 2 ? summary.average_order_paisa : summary.collected_paisa) || 0)}" data-count-format="${index === 0 || index === 2 || index === 3 ? "money" : "integer"}">${esc(value)}</strong><small>${esc(note)}</small>${change ? `<span class="stat-change">${esc(change)}</span>` : ""}</div>`,
    )
    .join("");
}
function animateCounters(root) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  for (const element of root.querySelectorAll("[data-count-value]")) {
    const target = Number(element.dataset.countValue);
    if (!Number.isFinite(target) || target <= 0) continue;
    const format = (value) =>
      element.dataset.countFormat === "money"
        ? money(Math.round(value))
        : Math.round(value).toLocaleString();
    const start = performance.now();
    const duration = 720;
    element.textContent = format(0);
    const tick = (now) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - progress) ** 3;
      element.textContent = format(target * eased);
      if (progress < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}
function changeText(current, prior, label) {
  const now = Number(current || 0);
  const before = Number(prior || 0);
  if (!before) return now ? "No previous activity to compare" : "No change";
  const change = ((now - before) / before) * 100;
  const sign = change > 0 ? "+" : "";
  return `${sign}${change.toFixed(1)}% vs previous period ${label}`;
}
function dateLabel(value) {
  const date = new Date(value + "T12:00:00");
  return Number.isNaN(date.valueOf())
    ? value
    : date.toLocaleDateString(document.documentElement.lang || "en", {
        month: "short",
        day: "numeric",
      });
}
function categoryChart(rows) {
  const categories = rows
    .filter((row) => Number(row.sales_paisa) > 0)
    .slice(0, 5);
  const total = categories.reduce(
    (sum, category) => sum + Number(category.sales_paisa || 0),
    0,
  );
  if (!total)
    return '<p class="dashboard-empty">No category sales in this date range.</p>';
  const colors = ["#2f80ed", "#25b47e", "#8b6fe8", "#f0a04b", "#37b8c5"];
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  const arcs = categories
    .map((category, index) => {
      const value = Number(category.sales_paisa);
      const length = (value / total) * circumference;
      const arc = `<circle class="category-arc" cx="64" cy="64" r="${radius}" stroke="${colors[index]}" style="--arc-length:${length.toFixed(2)}px;--arc-offset:${offset.toFixed(2)}px;--arc-delay:${index * 100}ms"/>`;
      offset += length;
      return arc;
    })
    .join("");
  return `<div class="category-chart">
    <div class="donut-wrap">
      <svg viewBox="0 0 128 128" role="img" aria-label="Top categories by net merchandise sales">
        <circle class="donut-track" cx="64" cy="64" r="${radius}"/>
        ${arcs}
      </svg>
      <div class="donut-center"><strong>${esc(money(total))}</strong><span>Top categories</span></div>
    </div>
    <ol class="category-legend">${categories
      .map((category, index) => {
        const percent = (Number(category.sales_paisa) / total) * 100;
        return `<li><span class="legend-dot" style="--legend-color:${colors[index]}"></span><span class="legend-name">${esc(category.category)}</span><strong>${percent.toFixed(1)}%</strong></li>`;
      })
      .join("")}</ol>
  </div>`;
}
function salesChart(series) {
  if (!series.length)
    return '<p class="dashboard-empty">No sales data in this date range.</p>';
  const bucketCount = Math.min(12, series.length);
  const buckets = Array.from({ length: bucketCount }, (_, index) => {
    const start = Math.floor((index * series.length) / bucketCount);
    const end = Math.floor(((index + 1) * series.length) / bucketCount);
    const slice = series.slice(start, end);
    return {
      from: slice[0].date,
      to: slice[slice.length - 1].date,
      sales_paisa: slice.reduce(
        (sum, point) => sum + Number(point.sales_paisa || 0),
        0,
      ),
      orders: slice.reduce((sum, point) => sum + Number(point.orders || 0), 0),
    };
  });
  const maximum = Math.max(1, ...buckets.map((bucket) => bucket.sales_paisa));
  const peak = buckets.reduce(
    (best, bucket) =>
      bucket.sales_paisa > best.sales_paisa ? bucket : best,
    buckets[0],
  );
  return `<div class="sales-chart" role="img" aria-label="Net merchandise sales by date">
    <div class="sales-chart-grid" aria-hidden="true">
      ${buckets
        .map((bucket, index) => {
          const height = (bucket.sales_paisa / maximum) * 100;
          return `<div class="sales-bar-column" title="${esc(dateLabel(bucket.from))}${bucket.to !== bucket.from ? ` – ${esc(dateLabel(bucket.to))}` : ""}: ${esc(money(bucket.sales_paisa))}; ${bucket.orders} orders">
            <div class="sales-bar-track"><span class="sales-bar" style="--bar-height:${height.toFixed(2)}%;--bar-delay:${index * 45}ms"></span></div>
            <small>${esc(dateLabel(bucket.from))}</small>
          </div>`;
        })
        .join("")}
    </div>
    <div class="sales-chart-footer"><span>Sales, BDT</span><strong>Peak ${esc(money(peak.sales_paisa))}</strong></div>
  </div>`;
}
function earningsCard(info) {
  const current = Number(info.summary?.sales_paisa || 0);
  const previous = Number(info.previous?.sales_paisa || 0);
  const combined = current + previous;
  const share = combined ? (current / combined) * 100 : 0;
  const circumference = 2 * Math.PI * 48;
  const arc = (circumference * share) / 100;
  return `<article class="dashboard-card earnings-card">
    <div class="dashboard-card-head"><div><p class="eyebrow">EARNINGS</p><h3>Sales comparison</h3></div></div>
    <div class="earnings-gauge">
      <svg viewBox="0 0 120 120" role="img" aria-label="Current period share of current and previous period sales">
        <circle class="earnings-track" cx="60" cy="60" r="48"/>
        <circle class="earnings-arc" cx="60" cy="60" r="48" style="--gauge-length:${arc.toFixed(2)}px;--gauge-circumference:${circumference.toFixed(2)}px"/>
      </svg>
      <div class="earnings-center"><strong>${share.toFixed(0)}%</strong><span>Current share</span></div>
    </div>
    <p class="earnings-total">${money(current)}<small>Net sales this period</small></p>
    <div class="earnings-legend"><span><i class="legend-dot current-dot"></i>Current ${money(current)}</span><span><i class="legend-dot previous-dot"></i>Previous ${money(previous)}</span></div>
    <div class="earnings-balance"><span>Available balance · all time</span><strong>${money(info.balance?.available_paisa || 0)}</strong><small>Ledger balance only; not a completed transfer.</small></div>
    <div class="earnings-meta"><span>Collected ${money(info.summary?.collected_paisa || 0)}</span><span>Refunded ${money(info.summary?.refunded_paisa || 0)}</span></div>
  </article>`;
}
function renderMessages() {
  const target = document.querySelector("#priority-messages");
  if (!target) return;
  const count = document.querySelector("#message-count");
  const unread = inboxConversations
    .filter((conversation) => Number(conversation.unread) > 0)
    .sort((a, b) => String(b.updated_at || "").localeCompare(a.updated_at || ""));
  const total = unread.reduce(
    (sum, conversation) => sum + Number(conversation.unread || 0),
    0,
  );
  if (inboxError) {
    if (count) count.textContent = "—";
    target.innerHTML = `<p class="dashboard-empty">${esc(inboxError)} <button class="text-button" type="button" data-retry-inbox>Retry</button></p>`;
    return;
  }
  if (count) count.textContent = total.toLocaleString();
  if (!unread.length) {
    target.innerHTML =
      '<p class="dashboard-empty">You are all caught up. New customer messages will appear here.</p>';
    return;
  }
  target.innerHTML = unread
    .slice(0, 5)
    .map(
      (conversation) =>
        `<a class="priority-message" href="/chat.html?conversation=${encodeURIComponent(`${conversation.channel}:${conversation.id}`)}"><span class="priority-message-count">${Number(conversation.unread).toLocaleString()}</span><span class="priority-message-copy"><strong>${esc(conversation.subject || "Customer message")}</strong><small>${esc(conversation.owner_name || "Customer")} · ${esc(conversation.channel === "ticket" ? conversation.kind : "Product / store inquiry")}</small><span>${esc(conversation.preview || "Open conversation")}</span></span><span class="priority-arrow" aria-hidden="true">→</span></a>`,
    )
    .join("");
}
let inboxError = "";
function renderOverview() {
  toolbar.innerHTML = `<label class="dashboard-range">Date range<select id="dashboard-range" aria-label="Dashboard date range"><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option></select></label><button class="button secondary" type="button" id="export-dashboard">Export CSV</button>`;
  const range = document.querySelector("#dashboard-range");
  range.value = String(rangeDays);
  range.addEventListener("change", async () => {
    const previousDays = rangeDays;
    rangeDays = Number(range.value);
    try {
      await loadInsights();
      render();
    } catch (error) {
      rangeDays = previousDays;
      range.value = String(previousDays);
      alertText(error.message);
    }
  });
  const info = insightData || {};
  const series = info.series || [];
  const lowStock = info.low_stock || [];
  const lowStockCount = Number(info.low_stock_count || 0);
  const pendingOrders = Number(info.pending_orders || 0);
  const pendingOrderRows = info.pending_orders_list || [];
  const pendingProducts = Number(overviewData?.products?.pending || 0);
  const pendingSellers = Number(overviewData?.pending_sellers || 0);
  const workCount =
    pendingOrders +
    pendingProducts +
    (mode === "admin" ? pendingSellers : 0) +
    lowStockCount;
  const messageSoundText = soundEnabled ? "Sound: On" : "Sound: Off";
  const lowStockMarkup = lowStock
    .slice(0, 5)
    .map(
      (item) =>
        `<button type="button" class="priority-work-row" data-open-view="approved"><span class="priority-work-value">${Number(item.stock)}</span><span>${esc(item.name)}${item.sku ? ` · ${esc(item.sku)}` : ""}<small>Stock remaining</small></span><span aria-hidden="true">→</span></button>`,
    )
    .join("");
  const moreLowStock =
    lowStockCount > lowStock.length
      ? `<button type="button" class="priority-work-row" data-open-view="approved"><span class="priority-work-value">+${lowStockCount - lowStock.length}</span><span>More low-stock product / variant rows</span><span aria-hidden="true">→</span></button>`
      : "";
  const pendingOrdersMarkup = pendingOrderRows.length
    ? `<div class="pending-order-list">${pendingOrderRows
        .slice(0, 4)
        .map(
          (order) =>
            `<button type="button" class="pending-order-row" data-open-view="orders" aria-label="Review order #${Number(order.order_id)} in order management"><span><strong>#${Number(order.order_id)}</strong><small>${esc(dateLabel(order.order_date || String(order.created_at || "").slice(0, 10)))}</small></span><span class="pending-order-details"><span class="order-status">${esc(order.pending_statuses || order.statuses || "Placed")}</span><small>${Number(order.item_count)} item${Number(order.item_count) === 1 ? "" : "s"}${Number(order.pending_item_count) < Number(order.item_count) ? ` · ${Number(order.pending_item_count)} pending` : ""}</small></span><strong>${money(order.sales_paisa || 0)}</strong></button>`,
        )
        .join("")}</div>`
    : `<p class="dashboard-empty">${pendingOrders ? `${pendingOrders} order${pendingOrders === 1 ? "" : "s"} need review. Open Orders to view details.` : "No pending orders right now."}</p>`;
  const categoryRows = info.top_categories || [];
  const appLinks =
    mode === "admin"
      ? `<a href="/business.html">Seller performance &amp; commission <span aria-hidden="true">→</span></a><a href="/finance.html">COD collections &amp; payouts <span aria-hidden="true">→</span></a><a href="/service-center.html">Support queue <span aria-hidden="true">→</span></a>`
      : `<a href="/advanced-product.html">Create a product <span aria-hidden="true">→</span></a><a href="/finance.html">Balances &amp; payouts <span aria-hidden="true">→</span></a><a href="/business.html">Store profile &amp; notices <span aria-hidden="true">→</span></a>`;
  content.innerHTML = `<section class="dashboard-overview" aria-label="${mode === "admin" ? "Admin" : "Seller"} dashboard overview">
    <div class="dashboard-top-grid">
      <section class="dashboard-kpi-rail" aria-label="Key performance indicators">${stats.innerHTML}</section>
      <article class="dashboard-card category-card">
        <div class="dashboard-card-head"><div><p class="eyebrow">SALES MIX</p><h3>Top categories</h3><p class="dashboard-caption">Distribution of the leading categories by net merchandise sales.</p></div></div>
        ${categoryChart(categoryRows)}
      </article>
      <article class="dashboard-card trend-card">
        <div class="dashboard-card-head"><div><p class="eyebrow">PERFORMANCE</p><h3>Sales overview</h3><p class="dashboard-caption">Bangladesh dates · excludes shipping and cancelled items; recorded refunds are deducted.</p></div></div>
        ${salesChart(series)}
      </article>
    </div>
    <article class="dashboard-card recent-card">
      <div class="dashboard-card-head"><div><p class="eyebrow">LATEST ACTIVITY</p><h3>Recent orders</h3><p class="dashboard-caption">Latest orders in the selected period.</p></div><button type="button" class="button secondary" data-open-view="orders">Manage orders <span aria-hidden="true">→</span></button></div>
      ${renderRecentOrders(info.recent_orders || [])}
    </article>
    <div class="dashboard-bottom-grid">
      <article class="dashboard-card products-card">
        <div class="dashboard-card-head"><div><p class="eyebrow">BEST PERFORMERS</p><h3>Top products</h3><p class="dashboard-caption">By net merchandise sales in the selected period.</p></div></div>
        ${renderRankedList(info.top_products || [], "product_name", "sales_paisa")}
      </article>
      ${earningsCard(info)}
      <article class="dashboard-card action-card">
        <div class="dashboard-card-head"><div><p class="eyebrow">PRIORITY</p><h3>Pending orders <span class="message-count">${pendingOrders}</span></h3></div><button type="button" class="button secondary sound-toggle" id="message-sound" aria-pressed="${soundEnabled}">${messageSoundText}</button></div>
        ${pendingOrdersMarkup}
        <button type="button" class="dashboard-more" data-open-view="orders">Review all orders <span aria-hidden="true">→</span></button>
        <div class="action-divider"></div>
        <div class="dashboard-card-head action-subhead"><div><p class="eyebrow">WORK QUEUE · ${workCount}</p><h3>Needs attention</h3></div></div>
        <div class="priority-work-list">
          ${mode === "admin" ? `<button type="button" class="priority-work-row" data-open-view="applications"><span class="priority-work-value">${pendingSellers}</span><span>Seller applications<small>Awaiting review</small></span><span aria-hidden="true">→</span></button>` : ""}
          <button type="button" class="priority-work-row" data-open-view="pending"><span class="priority-work-value">${pendingProducts}</span><span>Products awaiting review<small>Pending catalog approval</small></span><span aria-hidden="true">→</span></button>
          ${lowStockMarkup}${moreLowStock}
        </div>
        <div class="action-divider"></div>
        <div class="dashboard-card-head action-subhead"><div><p class="eyebrow">PRIORITY INBOX</p><h3>Customer messages <span id="message-count" class="message-count">0</span></h3></div></div>
        <p class="dashboard-caption">Unread messages for authorized support and store conversations.</p>
        <div id="priority-messages"></div>
        <a class="dashboard-more" href="/chat.html">Open full inbox <span aria-hidden="true">→</span></a>
        <p class="sound-note">Message sound is off by default. Enable it here if needed.</p>
        <nav class="work-quicklinks" aria-label="${mode === "admin" ? "Admin" : "Seller"} workspace shortcuts">${appLinks}</nav>
      </article>
    </div>
  </section>`;
  renderMessages();
  animateCounters(content);
  document.querySelector("#export-dashboard").addEventListener("click", exportDashboard);
  document.querySelector("#message-sound").addEventListener("click", toggleSound);
}
function renderRankedList(rows, label, amount) {
  if (!rows.length)
    return '<p class="dashboard-empty">No sales data in this date range.</p>';
  return `<ol class="ranked-list">${rows.slice(0, 5).map((row, index) => `<li><span class="rank-index">${index + 1}</span><span class="rank-name">${esc(row[label])}</span><strong>${money(row[amount] || 0)}</strong></li>`).join("")}</ol>`;
}
function renderRecentOrders(rows) {
  if (!rows.length)
    return '<p class="dashboard-empty">No orders in this date range.</p>';
  return `<div class="table-wrap recent-orders-wrap"><table class="data-table recent-orders-table"><thead><tr><th>Order</th><th>Date</th><th>Items</th><th>Status</th><th class="amount-cell">Net sales</th></tr></thead><tbody>${rows.slice(0, 8).map((order) => `<tr><td class="order-number">#${Number(order.order_id)}</td><td>${esc(dateLabel(order.order_date || String(order.created_at || "").slice(0, 10)))}</td><td>${Number(order.item_count)} item${Number(order.item_count) === 1 ? "" : "s"}</td><td><span class="order-status">${esc(order.statuses || "Placed")}</span></td><td class="amount-cell">${money(order.sales_paisa || 0)}</td></tr>`).join("")}</tbody></table></div>`;
}
function exportDashboard() {
  const lines = [
    ["Bangladesh date", "Net merchandise sales (BDT paisa)", "Orders"],
    ...(insightData?.series || []).map((point) => [
      point.date,
      Number(point.sales_paisa || 0),
      Number(point.orders || 0),
    ]),
  ];
  const csv = "\uFEFF" + lines.map((row) => row.join(",")).join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `bongorabd-dashboard-${insightData.range.from}-to-${insightData.range.to}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
}
async function loadInsights() {
  insightData = await api(`/api/business/insights?days=${rangeDays}`);
}
async function loadInbox() {
  const data = await api("/api/experience/inbox");
  const next = data.conversations || [];
  if (inboxInitialized && soundEnabled) {
    const previous = new Map(
      inboxConversations.map((conversation) => [
        `${conversation.channel}:${conversation.id}`,
        { unread: Number(conversation.unread || 0), preview: conversation.preview },
      ]),
    );
    const hasNewUnread = next.some((conversation) => {
      const old = previous.get(`${conversation.channel}:${conversation.id}`);
      return (
        Number(conversation.unread || 0) > 0 &&
        (!old ||
          Number(conversation.unread || 0) > old.unread ||
          (conversation.preview && conversation.preview !== old.preview))
      );
    });
    if (hasNewUnread) playMessageSound();
  }
  inboxConversations = next;
  inboxError = "";
  inboxInitialized = true;
  renderMessages();
}
async function setupAudio() {
  if (!audioContext) {
    if (!window.AudioContext) throw Error("Audio alerts are not supported by this browser.");
    audioContext = new AudioContext();
  }
  if (audioContext.state === "suspended") await audioContext.resume();
}
function playMessageSound() {
  if (!soundEnabled || !audioContext || audioContext.state !== "running") return;
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.type = "sine";
  oscillator.frequency.value = 880;
  gain.gain.setValueAtTime(0.0001, audioContext.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.08, audioContext.currentTime + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, audioContext.currentTime + 0.18);
  oscillator.connect(gain);
  gain.connect(audioContext.destination);
  oscillator.start();
  oscillator.stop(audioContext.currentTime + 0.2);
}
async function toggleSound() {
  soundEnabled = !soundEnabled;
  localStorage.setItem(
    "bongora-dashboard-message-sound",
    soundEnabled ? "on" : "off",
  );
  if (soundEnabled) {
    try {
      await setupAudio();
    } catch (error) {
      soundEnabled = false;
      localStorage.setItem("bongora-dashboard-message-sound", "off");
      alertText(error.message);
    }
  }
  const button = document.querySelector("#message-sound");
  if (button) {
    button.setAttribute("aria-pressed", String(soundEnabled));
    button.textContent = soundEnabled ? "Sound: On" : "Sound: Off";
  }
}
function productTable(rows, admin = false) {
  if (!rows.length)
    return '<div class="empty">এই সেকশনে এখন কোনো Product নেই।</div>';
  return `<div class="table-wrap"><table class="data-table"><thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Stock</th><th>Status</th><th>Actions</th></tr></thead><tbody>${rows.map((p) => `<tr><td><div class="product-name">${p.image_name ? `<img class="thumb" loading="lazy" src="/uploads/${encodeURIComponent(p.image_name)}" alt="">` : ""}${esc(p.name)}</div><small>Product code: ${esc(p.product_code || "Not assigned")}${admin ? " · Seller code: " + esc(p.seller_code || "Not assigned") + " · " + esc(p.store_name) : ""}</small>${p.rejection_reason ? `<div class="reason">Reason: ${esc(p.rejection_reason)}</div>` : ""}</td><td>${esc(p.category)}</td><td>${money(p.price_paisa)}</td><td>${p.stock}${p.stock <= 5 ? '<br><small style="color:#b7502b;font-weight:700">⚠ Low stock</small>' : ""}</td><td><span class="badge ${esc(p.status)}">${esc(p.status)}</span></td><td><div class="actions">${admin ? (p.status === "pending" ? `<button class="button secondary" data-action="approve" data-id="${p.id}">Approve</button><button class="button danger" data-action="reject" data-id="${p.id}">Reject</button>` : "—") : `<a class="button secondary" href="/advanced-product.html?id=${p.id}">Product Studio</a><button class="button secondary" data-action="edit" data-id="${p.id}">Quick Edit</button><button class="button secondary" data-action="image" data-id="${p.id}">Image</button><button class="button danger" data-action="remove" data-id="${p.id}">Remove</button>`}</div></td></tr>`).join("")}</tbody></table></div>`;
}
function productForm(p) {
  const editing = Boolean(p);
  return `<form id="product-form" class="form-grid"><label>Product Name<input name="name" minlength="3" maxlength="120" required value="${esc(p?.name || "")}"></label><label>Category<input name="category" minlength="2" maxlength="80" required value="${esc(p?.category || "")}"></label><label>Price (BDT)<input name="price" type="number" step="0.01" min="0.01" required value="${p ? (p.price_paisa / 100).toFixed(2) : ""}"></label><label>Stock<input name="stock" type="number" min="0" max="1000000" required value="${p?.stock ?? 0}"></label><label class="span2">Description<textarea name="description" minlength="10" maxlength="1000" required>${esc(p?.description || "")}</textarea></label><div class="span2"><p class="form-note">${editing ? "Changes send this product for approval again." : "New listings are reviewed before publication."} <a href="/advanced-product.html${p ? "?id=" + p.id : ""}">Advanced Product Studio → Multiple photos, size/color variants & preview</a></p><button class="button" type="submit">${editing ? "Save Changes" : "Submit Product"}</button> ${editing ? '<button type="button" class="button secondary" id="cancel-edit">Cancel</button>' : ""}</div></form>`;
}
function render() {
  drawStats();
  stats.hidden = true;
  document.querySelectorAll(".nav-item[data-view]").forEach((b) => {
    b.classList.toggle("active", b.dataset.view === view);
    b.setAttribute("aria-current", b.dataset.view === view ? "page" : "false");
  });
  const labels = {
    overview: "Overview",
    add: "Add Product",
    approved: "Approved Products",
    pending: "Pending Products",
    rejected: "Rejected Products",
    store: "My Store",
    orders: "Orders (COD)",
    sellers: "Seller List",
    applications: "Pending Seller Applications",
    website: "Website Management",
  };
  document.querySelector("#page-title").textContent =
    labels[view] || "Dashboard";
  document.querySelector("#section-title").textContent =
    labels[view] || "Dashboard";
  toolbar.replaceChildren();
  if (view === "overview") {
    renderOverview();
    return;
  }
  if (["approved", "pending", "rejected"].includes(view)) {
    let rows = products.filter((p) => p.status === view);
    const search = document.createElement("input");
    search.className = "search";
    search.type = "search";
    search.placeholder = "Search products...";
    search.setAttribute("aria-label", "Search products");
    toolbar.append(search);
    const paint = () => {
      const q = search.value.trim().toLowerCase();
      content.innerHTML = productTable(
        rows.filter((p) =>
          (p.name + " " + p.category + " " + (p.store_name || ""))
            .toLowerCase()
            .includes(q),
        ),
        mode === "admin",
      );
    };
    search.addEventListener("input", paint);
    paint();
    return;
  }
  if (view === "add") {
    content.innerHTML = productForm();
    bindProductForm();
    return;
  }
  if (view === "store") {
    content.innerHTML = store
      ? `<section class="ui-card"><h3>${esc(store.name)}</h3><p>${esc(store.category)}</p><p>${esc(store.about)}</p><p class="ui-note">Store name, category and description changes require a reason and administrator approval. Current details remain visible while a request is pending.</p><button class="button" type="button" data-request-store>Request store changes</button><a class="ui-secondary" href="/store-requests.html">Request history</a></section>`
      : '<div class="empty">Store not found.</div>';
    return;
  }
  if (view === "sellers") {
    content.innerHTML = sellers.length
      ? sellers
          .map(
            (s) =>
              `<div class="list-card"><div><h3>${esc(s.name)} <span class="badge approved">Approved</span></h3><p>${esc(s.fullname)} · ${esc(s.email)} · ${esc(s.category)}</p><small>Store #${s.id} · ${s.product_count} products</small></div></div>`,
          )
          .join("")
      : '<div class="empty">No approved sellers yet.</div>';
    return;
  }
  if (view === "applications") {
    const pending = apps.filter((a) => a.status === "pending");
    content.innerHTML = pending.length
      ? pending
          .map(
            (a) =>
              `<div class="list-card"><div><h3>${esc(a.shop)} <span class="badge pending">Pending</span></h3><p>${esc(a.fullname)} · ${esc(a.email)}</p><p>${esc(a.category)} · ${esc(a.phone)}</p><small>${esc(a.about)}</small></div><div class="actions"><button class="button secondary" data-action="seller-approve" data-id="${a.id}">Approve</button><button class="button danger" data-action="seller-reject" data-id="${a.id}">Reject</button></div></div>`,
          )
          .join("")
      : '<div class="empty">No pending seller applications.</div>';
    return;
  }
  if (view === "website") {
    window.BongoraWebsiteManager?.(content, toolbar, api, alertText);
    return;
  }
  if (view === "orders") {
    content.innerHTML = "<p>Orders loading…</p>";
    renderOrders();
    return;
  }
}
async function renderOrders() {
  try {
    await window.BongoraOps.orders(content);
  } catch (e) {
    content.textContent = e.message;
  }
}
content.addEventListener("click", async (e) => {
  const t = e.target.closest("button[data-track]");
  if (t) {
    const courier = prompt("Courier name (e.g. local delivery service):");
    if (courier === null) return;
    const tracking = prompt("Tracking number (leave blank if unavailable):");
    if (tracking === null) return;
    try {
      await api("/api/orders/tracking", "POST", {
        item_id: Number(t.dataset.track),
        courier_name: courier,
        tracking_number: tracking,
      });
      await renderOrders();
      alertText("Tracking saved");
    } catch (err) {
      alertText(err.message);
    }
    return;
  }
  const b = e.target.closest("button[data-order-status]");
  if (!b) return;
  const status = b.dataset.orderStatus;
  if (!confirm(`Mark order item ${status}?`)) return;
  b.disabled = true;
  try {
    await api("/api/orders/item-status", "POST", {
      item_id: Number(b.dataset.item),
      status,
    });
    await renderOrders();
    alertText("Order item updated");
  } catch (err) {
    alertText(err.message);
    b.disabled = false;
  }
});
function bindProductForm(p) {
  document
    .querySelector("#cancel-edit")
    ?.addEventListener("click", () => change("approved"));
  document
    .querySelector("#product-form")
    .addEventListener("submit", async (e) => {
      e.preventDefault();
      const button = e.target.querySelector("[type=submit]");
      button.disabled = true;
      try {
        const d = Object.fromEntries(new FormData(e.target));
        d.price_paisa = Math.round(Number(d.price) * 100);
        d.stock = Number(d.stock);
        delete d.price;
        if (p) d.product_id = p.id;
        const result = await api(
          p ? "/api/seller/product-edit" : "/api/seller/product-create",
          "POST",
          d,
        );
        await refresh();
        change("pending");
        alertText(result.message);
      } catch (err) {
        alertText(err.message);
      } finally {
        button.disabled = false;
      }
    });
}
function change(v) {
  view = v;
  alertText("");
  render();
}
async function refresh() {
  overviewData = await api("/api/business/dashboard");
  if (mode === "seller") {
    [products, store] = await Promise.all([
      api("/api/seller/products").then((r) => r.products),
      api("/api/seller/store").then((r) => r.store),
    ]);
  } else {
    [products, apps, sellers] = await Promise.all([
      api("/api/admin/products").then((r) => r.products),
      api("/api/admin/applications").then((r) => r.applications),
      api("/api/admin/sellers").then((r) => r.sellers),
    ]);
  }
  await loadInsights();
}
content.addEventListener("click", (event) => {
  const button = event.target.closest("[data-open-view]");
  if (button) change(button.dataset.openView);
  if (event.target.closest("[data-retry-inbox]"))
    loadInbox().catch((error) => alertText(error.message));
});
document.addEventListener("pointerdown", () => {
  if (soundEnabled && !audioContext)
    setupAudio().catch((error) => alertText(error.message));
});
document.addEventListener("keydown", () => {
  if (soundEnabled && !audioContext)
    setupAudio().catch((error) => alertText(error.message));
});
content.addEventListener("click", async (e) => {
  const b = e.target.closest("button[data-action]");
  if (!b) return;
  const action = b.dataset.action,
    id = Number(b.dataset.id),
    p = products.find((p) => p.id === id);
  if (!p && !action.startsWith("seller-")) return;
  if (action === "edit") {
    view = "add";
    render();
    document.querySelector("#section-title").textContent =
      "Edit Product #" + id;
    content.innerHTML = productForm(p);
    bindProductForm(p);
    return;
  }
  if (action === "image") {
    const picker = document.createElement("input");
    picker.type = "file";
    picker.accept = "image/png,image/jpeg,image/webp";
    picker.onchange = async () => {
      const file = picker.files[0];
      if (!file) return;
      if (file.size > 1000000) {
        alertText("Image must be under 1 MB.");
        return;
      }
      try {
        const base64 = await new Promise((res, rej) => {
          const reader = new FileReader();
          reader.onload = () => res(String(reader.result).split(",")[1]);
          reader.onerror = rej;
          reader.readAsDataURL(file);
        });
        const r = await api("/api/seller/product-image", "POST", {
          product_id: id,
          image_base64: base64,
        });
        await refresh();
        change("pending");
        alertText(r.message);
      } catch (err) {
        alertText(err.message);
      }
    };
    picker.click();
    return;
  }
  let reason = "";
  if (
    ["remove", "reject", "approve", "seller-approve", "seller-reject"].includes(
      action,
    )
  ) {
    b.disabled = true;
    const subject = action.startsWith("seller-")
      ? "Seller application #" + id
      : "Product #" + id + " · " + esc(p?.name || "");
    const fields =
      '<p class="full-width">' +
      subject +
      "</p>" +
      (action === "reject"
        ? '<label class="full-width">Reason visible to seller<textarea name="reason" required minlength="5" maxlength="500"></textarea></label>'
        : '<p class="ui-note full-width">' +
          (action === "remove"
            ? "Remove this public listing? Order history remains available."
            : action.includes("approve")
              ? "Confirm approval for this item."
              : "Confirm rejection for this application.") +
          "</p>");
    const answer = await BongoraOps.inputDialog(
      action.includes("approve")
        ? "Approve item"
        : action.includes("reject")
          ? "Reject item"
          : "Remove listing",
      fields,
    );
    if (!answer) {
      b.disabled = false;
      b.focus();
      return;
    }
    reason = answer.reason || "";
  }
  b.disabled = true;
  try {
    let r;
    if (action === "remove")
      r = await api("/api/seller/product-delete", "POST", { product_id: id });
    else if (action === "approve" || action === "reject")
      r = await api("/api/admin/product-review", "POST", {
        product_id: id,
        decision: action === "approve" ? "approved" : "rejected",
        reason,
      });
    else
      r = await api("/api/admin/review", "POST", {
        application_id: id,
        decision: action === "seller-approve" ? "approved" : "rejected",
      });
    await refresh();
    render();
    alertText(r.message);
  } catch (err) {
    alertText(err.message);
  } finally {
    b.disabled = false;
  }
});
document
  .querySelectorAll(".nav-item[data-view]")
  .forEach((b) => b.addEventListener("click", () => change(b.dataset.view)));
document.querySelector("#signout").addEventListener("click", async () => {
  try {
    await api("/api/signout", "POST", {});
    location.href = "/";
  } catch (e) {
    alertText(e.message);
  }
});
(async () => {
  try {
    const { user } = await api("/api/me");
    if (!user || user.role !== mode) {
      location.href =
        mode === "admin" ? "/admin-login.html" : "/seller-signin.html";
      return;
    }
    document.querySelector("#welcome").textContent = user.fullname;
    await refresh();
    render();
    try {
      await loadInbox();
    } catch (error) {
      inboxError = error.message;
      renderMessages();
    }
    setInterval(async () => {
      if (inboxPolling || document.visibilityState !== "visible") return;
      inboxPolling = true;
      try {
        await loadInbox();
      } catch (error) {
        inboxError = error.message;
        renderMessages();
      } finally {
        inboxPolling = false;
      }
    }, 15000);
  } catch (e) {
    alertText(e.message);
  }
})();
