"use strict";
(() => {
  const main = document.querySelector("main");
  if (main) {
    if (!main.id) main.id = "bongora-main";
    if (!main.hasAttribute("tabindex")) main.tabIndex = -1;
    const labels = {
      en: "Skip to main content",
      bn: "মূল কনটেন্টে যান",
      hi: "मुख्य सामग्री पर जाएँ",
      ar: "انتقل إلى المحتوى الرئيسي",
    };
    const skip = document.createElement("a");
    skip.className = "b-skip-link";
    skip.href = "#" + encodeURIComponent(main.id);
    const setLabel = (language) => {
      skip.textContent = labels[language] || labels.en;
    };
    setLabel(document.documentElement.lang.split("-")[0]);
    document.addEventListener("bongorabd:language", (event) => {
      setLabel(event.detail.lang);
    });
    document.body.prepend(skip);
  }
  window.bongoraMe = () =>
    window.bongoraSessionPromise ||
    (window.bongoraSessionPromise = fetch("/api/me", {
      credentials: "same-origin",
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    }).then((r) => {
      if (!r.ok) throw Error("Session unavailable");
      return r.json();
    }));
  const update = () => {
    let count = 0;
    try {
      const rows = JSON.parse(
        localStorage.getItem("bongora_demo_cart") || "[]",
      );
      if (Array.isArray(rows))
        count = rows.reduce(
          (n, r) =>
            n +
            (Number.isInteger(r?.quantity) && r.quantity > 0 ? r.quantity : 0),
          0,
        );
    } catch {}
    document
      .querySelectorAll("[data-cart-count]")
      .forEach((n) => (n.textContent = String(count)));
  };
  document.addEventListener("click", (e) =>
    document
      .querySelectorAll(".b-account[open],.category-dropdown[open]")
      .forEach((menu) => {
        if (!menu.contains(e.target)) menu.open = false;
      }),
  );
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape")
      document
        .querySelectorAll(".b-account[open],.category-dropdown[open]")
        .forEach((menu) => {
          menu.open = false;
          menu.querySelector("summary")?.focus();
        });
  });
  update();
  window.addEventListener("storage", update);
  document.addEventListener("click", () => queueMicrotask(update));
  document.addEventListener("change", () => queueMicrotask(update));
  const btn = document.getElementById("cartBtn");
  if (btn) btn.addEventListener("click", () => location.assign("/cart.html"));
  let unreadBusy = false;
  async function unread() {
    if (unreadBusy || document.visibilityState !== "visible") return;
    unreadBusy = true;
    try {
      const r = await fetch("/api/experience/unread", {
        credentials: "same-origin",
        signal: AbortSignal.timeout(10000),
      });
      if (!r.ok) return;
      const d = await r.json();
      document.querySelectorAll("[data-unread-count]").forEach((n) => {
        n.textContent = d.unread;
        n.hidden = !d.unread;
      });
    } catch {
    } finally {
      unreadBusy = false;
    }
  }
  window
    .bongoraMe()
    .then((d) => {
      if (
        !["customer", "seller", "admin"].includes(d.user?.role) &&
        !d.staff?.permissions?.includes("support") &&
        !d.store_staff?.permissions?.includes("support")
      )
        return;
      unread();
      setInterval(unread, 30000);
    })
    .catch(() => {});
})();
