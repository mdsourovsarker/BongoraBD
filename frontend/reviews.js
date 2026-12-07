"use strict";
(async () => {
  const p = window.BONGORA_PRODUCT;
  if (!p) return;
  const esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const api = async (url, data) => {
    const r = await fetch(url, {
      credentials: "same-origin",
      ...(data
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(data),
          }
        : {}),
    });
    const j = await r.json();
    if (!r.ok) throw Error(j.error || "Request failed");
    return j;
  };
  const me = await (
    window.bongoraMe ? window.bongoraMe() : api("/api/me")
  ).catch(() => ({ user: null }));
  const section = document.createElement("section");
  section.className = "reviews-section";
  section.style.cssText =
    "margin:28px 0;padding:24px;background:white;border:1px solid #dce5df;border-radius:16px";
  document
    .querySelector(".market-main")
    .insertBefore(section, document.querySelector(".related"));
  let kind = "product";
  async function load() {
    const id = kind === "product" ? p.id : p.store_id;
    try {
      const data = await api("/api/reviews?type=" + kind + "&id=" + id);
      section.innerHTML =
        '<h2>Customer reviews</h2><div class="actions"><button type="button" data-type="product">Product reviews</button><button type="button" data-type="seller">Seller reviews</button></div><h3>' +
        (kind === "product" ? "Product" : "Seller") +
        " · " +
        Number(data.average).toFixed(1) +
        " / 5 <small>(" +
        data.count +
        ' reviews)</small></h3><p role="status" id="review-status"></p>' +
        data.reviews
          .map(
            (r) =>
              '<article style="padding:16px 0;border-top:1px solid #e5eae6"><strong>' +
              esc(r.fullname) +
              "</strong> · " +
              r.rating +
              '/5 <small>✓ Verified purchase</small><p style="white-space:pre-wrap;overflow-wrap:anywhere">' +
              esc(r.body) +
              "</p>" +
              (r.can_delete
                ? '<button type="button" data-delete="' +
                  r.id +
                  '">Remove review</button>'
                : "") +
              "</article>",
          )
          .join("") +
        (!data.count
          ? "<p>No reviews yet. Share your experience after delivery.</p>"
          : "") +
        (me.user?.role === "customer"
          ? '<form id="review-form" style="display:grid;gap:12px;max-width:620px"><p>Review after delivery. Submitting again updates your existing review.</p><label>Rating <select name="rating" required><option value="5">5 — Excellent</option><option value="4">4 — Good</option><option value="3">3 — Average</option><option value="2">2 — Poor</option><option value="1">1 — Very poor</option></select></label><label>Your experience<textarea name="body" required minlength="5" maxlength="2000" rows="4" style="display:block;width:100%;padding:12px"></textarea></label><button type="submit">Submit review</button></form>'
          : !me.user
            ? '<p>To review, <a href="/signin.html">Customer Sign In</a>.</p>'
            : "");
    } catch (e) {
      section.textContent = e.message;
    }
  }
  section.addEventListener("click", async (e) => {
    const type = e.target.closest("[data-type]"),
      del = e.target.closest("[data-delete]");
    if (type) {
      kind = type.dataset.type;
      await load();
    }
    if (del && confirm("রিভিউ মুছবেন?")) {
      del.disabled = true;
      try {
        await api("/api/reviews/delete", {
          review_id: Number(del.dataset.delete),
        });
        await load();
      } catch (err) {
        section.querySelector("#review-status").textContent = err.message;
        del.disabled = false;
      }
    }
  });
  section.addEventListener("submit", async (e) => {
    if (e.target.id !== "review-form") return;
    e.preventDefault();
    const b = e.target.querySelector("button");
    b.disabled = true;
    try {
      const d = Object.fromEntries(new FormData(e.target));
      await api("/api/reviews/save", {
        target_type: kind,
        target_id: kind === "product" ? p.id : p.store_id,
        rating: Number(d.rating),
        body: d.body,
      });
      await load();
      section.querySelector("#review-status").textContent =
        "রিভিউ সংরক্ষিত হয়েছে।";
    } catch (err) {
      section.querySelector("#review-status").textContent = err.message;
      b.disabled = false;
    }
  });
  await load();
})().catch(() => {});
