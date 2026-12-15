"use strict";
const key = "bongora_demo_cart";
const itemsNode = document.querySelector("#items"),
  notice = document.querySelector("#notice"),
  subtotal = document.querySelector("#subtotal"),
  form = document.querySelector("#checkout"),
  shipping = document.querySelector("#shipping"),
  grand = document.querySelector("#grand"),
  zone = document.querySelector("#delivery_zone");
const money = (n) =>
  "৳" +
  (n / 100).toLocaleString("en-BD", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const esc = (x) =>
  String(x).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
function read() {
  try {
    const v = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(v)
      ? v
          .filter(
            (x) =>
              x &&
              Number.isInteger(x.id) &&
              Number.isInteger(x.quantity) &&
              x.id > 0 &&
              x.quantity > 0,
          )
          .slice(0, 30)
          .map((x) => ({
            ...x,
            variant_id:
              Number.isInteger(x.variant_id) && x.variant_id > 0
                ? x.variant_id
                : null,
          }))
      : [];
  } catch {
    return [];
  }
}
let cart = read();
let couponCode = "";
let cartSyncTimer = 0;
function save() {
  localStorage.setItem(key, JSON.stringify(cart));
  window.clearTimeout(cartSyncTimer);
  cartSyncTimer = window.setTimeout(() => {
    fetch("/api/customer/cart", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items: cart }),
    }).catch(() => {});
  }, 300);
}
let revision = 0,
  ready = false,
  placing = false;
const place = document.querySelector("#place");
function totals(a, b, c) {
  subtotal.textContent = a;
  shipping.textContent = b;
  grand.textContent = c;
}
async function request(url, payload) {
  const controller = new AbortController(),
    timer = setTimeout(() => controller.abort(), 15000);
  try {
    const r = await fetch(url, {
      method: payload === undefined ? "GET" : "POST",
      headers:
        payload === undefined ? {} : { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: payload === undefined ? undefined : JSON.stringify(payload),
      signal: controller.signal,
    });
    let j;
    try {
      j = await r.json();
    } catch {
      throw Error("Could not read the server response. Please try again.");
    }
    if (!r.ok)
      throw Error(
        r.status === 401
          ? "Sign in as a customer to place your order."
          : j.error || "Request failed. Please try again.",
      );
    return j;
  } catch (e) {
    if (e.name === "AbortError")
      throw Error("The server is taking too long. Please retry.");
    if (e instanceof TypeError)
      throw Error("Could not connect. Please try again.");
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
function render(rows) {
  itemsNode.innerHTML = rows
    .map((r, index) => {
      const p = r.product,
        item = cart[index],
        variants = p?.variants || [];
      const variant = variants.find((v) => v.id === item.variant_id);
      const label = variant
        ? [variant.size, variant.color, variant.model]
            .filter(Boolean)
            .join(" · ") || variant.sku
        : item.variant_id
          ? "Option #" + item.variant_id
          : variants.length
            ? "Choose an option"
            : "Standard";
      const name = p?.name || "Product #" + item.id;
      const image = p?.image_name || p?.images?.[0]?.image_name;
      const photo = image
        ? '<img src="/uploads/' +
          encodeURIComponent(image) +
          '" width="92" height="92" alt="' +
          esc(name) +
          '" loading="lazy" decoding="async">'
        : '<span class="photo-placeholder" aria-label="No photo">◇</span>';
      const options = variants.length
        ? '<label class="variant-field">Size / colour / model<select data-index="' +
          index +
          '" aria-label="' +
          esc(name) +
          ' — Option"><option value="">Choose the correct option</option>' +
          variants
            .map(
              (v) =>
                '<option value="' +
                v.id +
                '" ' +
                (v.id === item.variant_id ? "selected " : "") +
                (!v.stock ? "disabled " : "") +
                ">" +
                esc(
                  [v.size, v.color, v.model].filter(Boolean).join(" · ") ||
                    v.sku,
                ) +
                " (" +
                v.stock +
                " in stock)</option>",
            )
            .join("") +
          "</select></label>"
        : "";
      const unit = r.quote ? money(r.quote.unit_price_paisa) : "Not verified";
      const amount = r.quote ? money(r.quote.line_total_paisa) : "—";
      return (
        '<article class="cart-line"><a class="item-photo" href="/product.html?id=' +
        item.id +
        '">' +
        photo +
        '</a><div class="item-copy"><p class="item-store">' +
        esc(p?.store_name || "BONGORABD") +
        '</p><a class="item-name" href="/product.html?id=' +
        item.id +
        '">' +
        esc(name) +
        '</a><div><span class="variant-badge">' +
        esc(label) +
        "</span></div>" +
        options +
        '<p class="item-unit">Unit price <strong>' +
        unit +
        "</strong></p>" +
        (r.error
          ? '<p class="cart-error" role="alert">' + esc(r.error) + "</p>"
          : "") +
        '</div><div class="item-end"><strong class="item-total" aria-label="Item total">' +
        amount +
        '</strong><div class="quantity-control" role="group" aria-label="' +
        esc(name + " — " + label) +
        ' Quantity"><button type="button" data-action="minus" data-index="' +
        index +
        '" aria-label="Decrease quantity" ' +
        (item.quantity <= 1 ? "disabled" : "") +
        ">−</button><span>" +
        item.quantity +
        '</span><button type="button" data-action="plus" data-index="' +
        index +
        '" aria-label="Increase quantity" ' +
        (item.quantity >= Math.min(20, variant?.stock ?? p?.stock ?? 20)
          ? "disabled"
          : "") +
        '>+</button></div><button class="remove-item" type="button" data-action="remove" data-index="' +
        index +
        '" aria-label="' +
        esc(name + " — " + label) +
        ' Remove">× Remove</button></div></article>'
      );
    })
    .join("");
}
async function draw() {
  const version = ++revision;
  ready = false;
  place.disabled = true;
  notice.textContent = "";
  if (!cart.length) {
    form.closest(".checkout-panel").hidden = true;
    document.querySelector(".checkout-grid")?.classList.add("cart-is-empty");
    itemsNode.innerHTML =
      '<div class="empty-bag"><span class="photo-placeholder" aria-hidden="true">◇</span><h3>Your bag is ready for a new favourite</h3><p>There are no items yet. Find something you love.</p><a href="/products.html">Explore products ↗</a></div>';
    totals(money(0), money(0), money(0));
    return;
  }
  form.closest(".checkout-panel").hidden = false;
  document.querySelector(".checkout-grid")?.classList.remove("cart-is-empty");
  render(cart.map(() => ({})));
  totals("Checking…", "Checking…", "Checking…");
  try {
    const snapshot = cart.map((x) => ({ ...x }));
    const rows = await Promise.all(
      snapshot.map(async (item) => {
        try {
          const { product: p } = await request("/api/product?id=" + item.id);
          let error = "";
          const variants = p?.variants || [];
          const v = variants.find((v) => v.id === item.variant_id);
          if (!p) error = "This product is unavailable. Remove it to continue.";
          else if (variants.length && !v)
            error =
              "This option is unavailable. Choose another option from the list.";
          else if (!variants.length && item.variant_id != null)
            error =
              "This product no longer has these options. Remove it and add it again from its product page.";
          else if ((v ? v.stock : p.stock) < item.quantity)
            error =
              "Not enough stock. Reduce the quantity or choose another option.";
          return { product: p, error };
        } catch (e) {
          return { error: e.message };
        }
      }),
    );
    if (version !== revision) return;
    render(rows);
    if (rows.some((r) => r.error))
      throw Error(
        "Fix or remove the highlighted items to see your confirmed total.",
      );
    const quote = await request("/api/cart/quote", {
      items: snapshot,
      delivery_zone: zone.value,
      coupon_code: couponCode,
    });
    if (version !== revision) return;
    if (
      !quote ||
      !Array.isArray(quote.items) ||
      !["subtotal_paisa", "shipping_paisa", "total_paisa"].every(
        (k) => Number.isSafeInteger(quote[k]) && quote[k] >= 0,
      )
    )
      throw Error("Could not verify the order totals. Please retry.");
    render(
      rows.map((r, i) => ({
        ...r,
        quote: quote.items.find(
          (p) =>
            p.id === snapshot[i].id &&
            (p.variant_id || null) === (snapshot[i].variant_id || null),
        ),
      })),
    );
    totals(
      money(quote.subtotal_paisa),
      money(quote.shipping_paisa),
      money(quote.total_paisa),
    );
    const discountRow = document.querySelector("#coupon-discount-row"),
      discountNode = document.querySelector("#coupon-discount");
    if (discountRow && discountNode) {
      discountRow.hidden = !quote.discount_paisa;
      discountNode.textContent = "-" + money(quote.discount_paisa || 0);
    }
    ready = true;
    place.disabled = placing;
  } catch (e) {
    if (version !== revision) return;
    notice.textContent = e.message;
    totals("Not verified", "Not verified", "Not verified");
  }
}
itemsNode.addEventListener("click", (e) => {
  const b = e.target.closest("button[data-action]");
  if (!b || placing) return;
  const index = Number(b.dataset.index),
    p = cart[index];
  if (!p) return;
  if (b.dataset.action === "remove") cart.splice(index, 1);
  else if (b.dataset.action === "plus")
    p.quantity = Math.min(20, p.quantity + 1);
  else p.quantity = Math.max(1, p.quantity - 1);
  save();
  const couponForm = document.querySelector("#coupon-form");
  couponForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    couponCode = document.querySelector("#coupon-code").value.trim();
    const status = document.querySelector("#coupon-status");
    if (!couponCode) {
      couponCode = "";
      status.textContent = "Coupon removed.";
      await draw();
      return;
    }
    status.textContent = "Checking coupon…";
    await draw();
    status.textContent = couponCode ? "Coupon checked at checkout." : "";
  });
  draw();
});
itemsNode.addEventListener("change", (e) => {
  const select = e.target.closest("select[data-index]");
  if (!select || placing) return;
  const index = Number(select.dataset.index),
    item = cart[index];
  if (!item) return;
  item.variant_id = Number(select.value) || null;
  const other = cart.findIndex(
    (x, i) =>
      i !== index &&
      x.id === item.id &&
      (x.variant_id || null) === (item.variant_id || null),
  );
  if (other >= 0) {
    cart[other].quantity = Math.min(20, cart[other].quantity + item.quantity);
    cart.splice(index, 1);
  }
  save();
  draw();
});
zone.addEventListener("change", () => {
  if (!placing) draw();
});
document.querySelector("#retry").addEventListener("click", () => {
  if (!placing) draw();
});
(async () => {
  try {
    const cartResponse = await fetch("/api/customer/cart", {
      credentials: "same-origin",
      cache: "no-store",
    });
    if (cartResponse.ok) {
      const synced = await cartResponse.json();
      if (Array.isArray(synced.items) && synced.items.length) {
        cart = synced.items;
        localStorage.setItem(key, JSON.stringify(cart));
      } else if (cart.length) {
        save();
      }
    }
    const r = await fetch("/api/customer/profile");
    if (!r.ok) return;
    const { profile: p } = await r.json();
    if (p.phone) form.elements.phone.value = p.phone;
    if (p.fullname) form.elements.customer_name.value = p.fullname;
    if (p.delivery_address)
      form.elements.delivery_address.value = p.delivery_address;
    if (p.delivery_zone) zone.value = p.delivery_zone;
    await draw();
  } catch {}
})();
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!cart.length || !ready || placing) return;
  placing = true;
  const btn = place;
  btn.disabled = true;
  notice.textContent = "Checking your order…";
  try {
    const data = Object.fromEntries(new FormData(form));
    const confirmed = window.confirm(
      `অর্ডার দেওয়ার আগে নিশ্চিত করুন:\n\nনাম: ${data.customer_name}\nফোন: ${data.phone}\nঠিকানা: ${data.delivery_address}\nডেলিভারি এলাকা: ${data.delivery_zone === "dhaka" ? "Inside Dhaka" : "Outside Dhaka"}\n\nসব তথ্য সঠিক হলে OK চাপুন। পরিবর্তন করতে Cancel চাপুন।`,
    );
    if (!confirmed) {
      notice.textContent =
        "Check your delivery details. No order was placed because confirmation was cancelled.";
      return;
    }
    const requestPayload = JSON.stringify({
      items: cart,
      name: data.customer_name,
      phone: data.phone,
      address: data.delivery_address,
      zone: data.delivery_zone,
    });
    let pending;
    try {
      pending = JSON.parse(
        sessionStorage.getItem("bongora_pending_order") || "null",
      );
    } catch {}
    if (!pending || pending.payload !== requestPayload) {
      const bytes = new Uint8Array(20);
      crypto.getRandomValues(bytes);
      pending = {
        payload: requestPayload,
        key: Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(""),
      };
      sessionStorage.setItem("bongora_pending_order", JSON.stringify(pending));
    }
    const r = await request("/api/orders/place", {
      ...data,
      items: cart,
      delivery_confirmed: true,
      request_key: pending.key,
      coupon_code: couponCode,
    });
    sessionStorage.removeItem("bongora_pending_order");
    cart = [];
    save();
    notice.textContent = `অর্ডার #${r.order_id} তৈরি হয়েছে। Shipping ${money(r.shipping_paisa)} সহ মোট ${money(r.total_paisa)}।`;
    form.reset();
    await draw();
    sessionStorage.setItem("bongora_placed_order", String(r.order_id));
    window.location.assign(
      "/orders.html?placed=" + encodeURIComponent(r.order_id),
    );
  } catch (err) {
    notice.textContent = err.message;
  } finally {
    placing = false;
    btn.disabled = !cart.length || !ready;
  }
});
draw();
