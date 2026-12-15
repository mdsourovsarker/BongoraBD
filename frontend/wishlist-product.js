"use strict";
(() => {
  const states = new Map(),
    busy = new Set(),
    known = new Set();
  let role = null,
    pending = false,
    revision = Promise.resolve();
  const labels = () => ({
    save: window.BongoraI18n?.t("saveWishlist") || "Save to wishlist",
    saved: window.BongoraI18n?.t("savedWishlist") || "Saved to wishlist",
  });
  function notice(message) {
    let box = document.getElementById("wishlist-status");
    if (!box) {
      box = document.createElement("p");
      box.id = "wishlist-status";
      box.className = "wishlist-status";
      box.setAttribute("role", "status");
      document.body.append(box);
    }
    box.textContent = message;
    box.hidden = false;
    clearTimeout(box.timer);
    box.timer = setTimeout(() => (box.hidden = true), 5000);
  }
  function paint() {
    const text = labels();
    document.querySelectorAll("[data-wishlist-id]").forEach((b) => {
      const id = Number(b.dataset.wishlistId),
        saved = !!states.get(id);
      b.hidden = !!role && role !== "customer";
      b.disabled = busy.has(id);
      b.setAttribute("aria-pressed", String(saved));
      b.setAttribute("aria-label", saved ? text.saved : text.save);
      b.title = saved ? text.saved : text.save;
      const label = b.querySelector("[data-wishlist-label]");
      if (label) label.textContent = saved ? text.saved : text.save;
      const icon = b.querySelector("[data-wishlist-icon]");
      if (icon) icon.textContent = saved ? "♥" : "♡";
    });
  }
  async function refresh() {
    const ids = [
      ...new Set(
        [...document.querySelectorAll("[data-wishlist-id]")]
          .map((b) => Number(b.dataset.wishlistId))
          .filter((id) => Number.isSafeInteger(id) && id > 0 && !known.has(id)),
      ),
    ];
    if (!ids.length) {
      paint();
      return;
    }
    for (let i = 0; i < ids.length; i += 100) {
      const batch = ids.slice(i, i + 100);
      try {
        const r = await fetch("/api/wishlist/status?ids=" + batch.join(","), {
          credentials: "same-origin",
          cache: "no-store",
          signal: AbortSignal.timeout(10000),
        });
        if (!r.ok) throw Error("Wishlist unavailable");
        const d = await r.json();
        role = d.role;
        for (const id of batch) {
          states.set(id, d.saved_ids.includes(id));
          known.add(id);
        }
      } catch {
        notice("Wishlist unavailable. Please refresh to retry.");
      }
    }
    paint();
  }
  function schedule() {
    if (pending) return;
    pending = true;
    queueMicrotask(() => {
      pending = false;
      revision = revision.then(refresh).catch(() => {});
    });
  }
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-wishlist-id]");
    if (!b) return;
    e.preventDefault();
    const id = Number(b.dataset.wishlistId);
    await revision;
    if (!Number.isSafeInteger(id) || busy.has(id)) return;
    if (!known.has(id)) {
      await refresh();
      if (!known.has(id)) return;
    }
    if (!role) {
      location.assign(
        "/signin.html?next=" +
          encodeURIComponent(location.pathname + location.search),
      );
      return;
    }
    if (role !== "customer") return;
    busy.add(id);
    paint();
    try {
      const r = await fetch("/api/wishlist/save", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ product_id: id, saved: !states.get(id) }),
        signal: AbortSignal.timeout(10000),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error || "Could not save wishlist");
      states.set(id, d.saved);
      notice(d.saved ? labels().saved : "Removed from wishlist");
      document.dispatchEvent(
        new CustomEvent("bongorabd:wishlist", { detail: { id, saved: d.saved } }),
      );
      try {
        localStorage.setItem("bongora_wishlist_changed", String(Date.now()));
      } catch {}
    } catch (err) {
      notice(err.message);
    } finally {
      busy.delete(id);
      paint();
    }
  });
  new MutationObserver((records) => {
    if (
      records.some((r) =>
        [...r.addedNodes].some(
          (n) =>
            n.nodeType === 1 &&
            (n.matches?.("[data-wishlist-id]") ||
              n.querySelector?.("[data-wishlist-id]")),
        ),
      )
    )
      schedule();
  }).observe(document.body, { childList: true, subtree: true });
  window.addEventListener("storage", (e) => {
    if (e.key === "bongora_wishlist_changed") {
      known.clear();
      schedule();
    }
  });
  document.addEventListener("bongorabd:language", paint);
  schedule();
})();
