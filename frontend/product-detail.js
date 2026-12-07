"use strict";
const p = window.BONGORA_PRODUCT,
  qty = document.getElementById("qty"),
  notice = document.getElementById("productNotice"),
  select = document.getElementById("variantSelect");
const price = document.querySelector(".price-large"),
  stock = document.querySelector(".stock");
const money = (n) =>
  "৳" +
  (n / 100).toLocaleString("en-BD", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const chosen = () => (select ? select.options[select.selectedIndex] : null);
const maxStock = () =>
  select ? (select.value ? Number(chosen().dataset.stock) : 0) : p.stock;
const set = (n) => {
  const cap = maxStock();
  qty.max = cap;
  qty.value = cap ? Math.max(1, Math.min(cap, Number(n) || 1)) : 1;
};
const buttons = [
  document.getElementById("addCart"),
  document.getElementById("buyNow"),
];
function update() {
  const cap = maxStock();
  set(qty.value);
  buttons.forEach((b) => (b.disabled = !cap));
  if (select) {
    if (select.value) {
      price.textContent = money(Number(chosen().dataset.price));
      stock.textContent = cap
        ? "✓ Selected option: " + cap + " in stock"
        : "Out of stock";
    } else {
      price.textContent = money(p.base_price_paisa);
      stock.textContent = "Please choose a size / color / model";
    }
  }
}
if (select)
  select.addEventListener("change", () => {
    update();
    const url = new URL(location.href);
    if (select.value) url.searchParams.set("variant", select.value);
    else url.searchParams.delete("variant");
    history.replaceState({}, "", url.pathname + url.search);
  });
document.getElementById("minus").onclick = () => set(Number(qty.value) - 1);
document.getElementById("plus").onclick = () => set(Number(qty.value) + 1);
qty.addEventListener("change", () => set(qty.value));
document.querySelectorAll(".thumb[data-image]").forEach((b) =>
  b.addEventListener("click", () => {
    const img = document.getElementById("mainPhoto");
    if (img) {
      img.removeAttribute("srcset");
      img.removeAttribute("sizes");
      img.src = b.dataset.image;
      const photo = p.images.find((i) =>
        b.dataset.image.endsWith("/" + encodeURIComponent(i.image_name)),
      );
      img.alt =
        photo?.alt || document.querySelector(".product-info h1").textContent;
      document
        .querySelectorAll(".thumb")
        .forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
    }
  }),
);
function cart() {
  if (!maxStock()) {
    notice.textContent = "Please select an available product option first.";
    return false;
  }
  set(qty.value);
  const key = "bongora_demo_cart";
  let items = [];
  try {
    items = JSON.parse(localStorage.getItem(key) || "[]");
  } catch {}
  if (!Array.isArray(items)) items = [];
  const variant_id = select ? Number(select.value) : null;
  items = items
    .filter(
      (x) =>
        x &&
        Number.isInteger(x.id) &&
        !(x.id === p.id && (x.variant_id || null) === variant_id),
    )
    .slice(0, 29);
  items.push({ id: p.id, variant_id, quantity: Number(qty.value) });
  localStorage.setItem(key, JSON.stringify(items));
  notice.textContent = "✓ Added to cart! Open Cart to review your order.";
  notice.setAttribute("role", "status");
  notice.style.cssText =
    "display:block;background:#e8f7ef;color:#17653b;padding:12px;border-radius:10px;margin-top:12px;font-weight:700";
  return true;
}
document.getElementById("addCart").onclick = cart;
document.getElementById("buyNow").onclick = () => {
  if (cart()) location.href = "/cart.html";
};
update();
(async () => {
  try {
    const m = await (window.bongoraMe
      ? window.bongoraMe()
      : fetch("/api/me").then((r) => r.json()));
    if (m.user?.role !== "customer") return;
    const pref = await fetch("/api/personalization").then((r) => r.json());
    if (!pref.enabled) return;
    await fetch("/api/personalization/event", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "view", product_id: p.id }),
    });
  } catch {}
})();
