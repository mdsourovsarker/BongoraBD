"use strict";
// Optional, first-party observations only. Never reads form values or full URLs.
document.addEventListener("DOMContentLoaded", async () => {
  try {
    const identity = window.bongoraMe
      ? await window.bongoraMe()
      : await fetch("/api/me", { cache: "no-store" }).then((r) => r.json());
    if (identity.user?.role !== "customer") return;
    const r = await fetch("/api/marketing/consent", {
      cache: "no-store",
      credentials: "same-origin",
    });
    if (!r.ok) return;
    let preference = await r.json();
    const controls = document.getElementById("analytics-controls"),
      form = document.getElementById("analytics-consent-form");
    if (controls && form) {
      controls.hidden = false;
      form.elements.enabled.checked = preference.enabled;
      form.onsubmit = async (e) => {
        e.preventDefault();
        const response = await fetch("/api/marketing/consent", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ enabled: form.elements.enabled.checked }),
        });
        const result = await response.json();
        document.getElementById("analytics-result").textContent =
          result.message || result.error;
        if (response.ok) preference.enabled = form.elements.enabled.checked;
      };
    }
    const path = location.pathname,
      query = new URLSearchParams(location.search);
    function event(kind) {
      if (!preference.enabled) return;
      const match = path.match(/^\/p\/(\d+)\//);
      const pid = match
        ? Number(match[1])
        : path === "/product.html"
          ? Number(query.get("id"))
          : null;
      const payload = {
        event: kind,
        event_key: crypto.randomUUID(),
        product_id: pid,
        ...Object.fromEntries(
          ["source", "medium", "campaign"].map((k) => [
            k,
            (query.get("utm_" + k) || "").slice(0, 120),
          ]),
        ),
      };
      fetch("/api/marketing/event", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }).catch(() => {});
    }
    if (path === "/cart.html") {
      event("cart_view");
      document
        .getElementById("checkout")
        ?.addEventListener("focusin", () => event("checkout_view"), {
          once: true,
        });
    } else if (path.startsWith("/p/") || path === "/product.html")
      event("product_view");
    else if (
      ["/", "/index.html", "/products.html", "/category.html"].includes(path)
    )
      event("catalogue_view");
  } catch {
    /* Optional analytics must not interrupt shopping. */
  }
});
