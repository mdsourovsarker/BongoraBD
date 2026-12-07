"use strict";
const grid = document.getElementById("wishGrid"),
  msg = document.getElementById("wishMessage");
function node(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}
async function load() {
  const r = await fetch("/api/wishlist", {
    credentials: "same-origin",
    cache: "no-store",
  });
  if (r.status === 401) {
    msg.textContent = "Wishlist দেখতে Customer Sign In করুন।";
    const a = node("a", "wl-button", "Sign In");
    a.href = "/signin.html";
    msg.append(a);
    return;
  }
  if (!r.ok) {
    msg.textContent = "Wishlist লোড করা যায়নি।";
    return;
  }
  const data = await r.json();
  grid.replaceChildren();
  if (!data.products.length) {
    msg.textContent = "এখনো কোনো পণ্য Save করা হয়নি।";
    return;
  }
  for (const p of data.products) {
    const card = node("article", "wl-card");
    const link = node("a", "wl-photo");
    link.href = "/product.html?id=" + p.id;
    if (p.image_name) {
      const img = node("img");
      img.src = "/uploads/" + encodeURIComponent(p.image_name);
      img.alt = p.name;
      img.loading = "lazy";
      link.append(img);
    } else link.textContent = "🛍️";
    card.append(
      link,
      node("small", "", p.store_name),
      node("h2", "", p.name),
      node("strong", "", `৳${(p.price_paisa / 100).toFixed(2)}`),
    );
    const watch = node("button", "wl-button", "Watch price / stock");
    watch.onclick = async () => {
      try {
        const r = await fetch("/api/notifications/watch", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ product_id: p.id, enabled: true }),
        });
        const d = await r.json();
        msg.textContent = d.message || d.error;
        if (r.ok) {
          const a = node("a", "wl-button", "Notification preferences");
          a.href = "/notifications.html";
          msg.append(a);
        }
      } catch {
        msg.textContent = "Could not save alert preference";
      }
    };
    card.append(watch);
    const row = node("div", "wl-actions"),
      detail = node("a", "wl-button", "বিস্তারিত");
    detail.href = link.href;
    const remove = node("button", "wl-remove", "Remove ♡");
    remove.addEventListener("click", async () => {
      remove.disabled = true;
      try {
        const r = await fetch("/api/wishlist/save", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ product_id: p.id, saved: false }),
        });
        if (!r.ok) throw Error("Remove failed");
        try {
          localStorage.setItem("bongora_wishlist_changed", String(Date.now()));
        } catch {}
        await load();
      } catch {
        remove.disabled = false;
        msg.textContent = "Remove করা যায়নি।";
      }
    });
    row.append(detail, remove);
    card.append(row);
    grid.append(card);
  }
}
load().catch(() => (msg.textContent = "Network error"));
