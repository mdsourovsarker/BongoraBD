"use strict";
(() => {
  const { api, esc: E, money, chip, confirmAction } = BongoraOps,
    box = document.querySelector("#orders");
  const steps = ["placed", "processing", "shipped", "delivered"];
  const stamp = (s) => {
    const d = new Date(s);
    return isNaN(d)
      ? s
      : d.toLocaleString(document.documentElement.lang || "en");
  };
  async function load() {
    try {
      const d = await api("/api/orders");
      box.innerHTML = d.orders.length
        ? d.orders
            .map(
              (o) =>
                '<article class="checkout-panel order-card"><div class="page-heading"><div><p class="eyebrow">YOUR PURCHASE</p><h2>Order #' +
                o.id +
                '</h2><p class="ui-note">' +
                E(stamp(o.created_at)) +
                ' · Cash on Delivery</p></div><a class="ui-secondary" href="/api/invoice?order_id=' +
                o.id +
                '&format=pdf">Download invoice</a></div>' +
                o.items
                  .map((i) => {
                    const current = steps.indexOf(i.status);
                    return (
                      '<section class="cart-line"><div><strong>' +
                      E(i.product_name) +
                      '</strong><p class="ui-note">' +
                      E(i.variant_label || "Standard") +
                      " · Quantity " +
                      i.quantity +
                      '</p><div class="order-status-line" aria-label="Order progress">' +
                      (i.status === "cancelled"
                        ? chip("cancelled")
                        : steps
                            .map(
                              (s, n) =>
                                '<span class="order-step ' +
                                (n === current
                                  ? "current"
                                  : n < current
                                    ? "done"
                                    : "") +
                                '"' +
                                (n === current ? ' aria-current="step"' : "") +
                                ">" +
                                E(s) +
                                "</span>",
                            )
                            .join("")) +
                      "</div>" +
                      (i.tracking_number
                        ? "<p><strong>" +
                          E(i.courier_name) +
                          "</strong> · Tracking " +
                          E(i.tracking_number) +
                          "</p>"
                        : "") +
                      '<div class="order-actions"><button class="ui-secondary" type="button" data-history="' +
                      i.id +
                      '" aria-expanded="false">Status history</button><a class="ui-secondary" href="/service-center.html?kind=' +
                      (i.status === "delivered" ? "refund" : "dispute") +
                      "&item=" +
                      i.id +
                      '">' +
                      (i.status === "delivered"
                        ? "Return or get help"
                        : "Get order help") +
                      '</a><button class="ui-secondary" type="button" data-chat-handoff-item="' +
                      i.id +
                      '" data-chat-handoff-store="' +
                      i.store_id +
                      '">Chat with seller</button></div><div class="order-history" id="history-' +
                      i.id +
                      '" hidden></div></div><div><strong>' +
                      money(i.line_total_paisa) +
                      "</strong>" +
                      (["placed", "processing"].includes(i.status)
                        ? '<button class="ui-secondary ui-danger" type="button" data-cancel="' +
                          i.id +
                          '">Cancel item</button>'
                        : "") +
                      "</div></section>"
                    );
                  })
                  .join("") +
                '<div class="cart-total"><span>Merchandise</span><strong>' +
                money(o.subtotal_paisa ?? o.total_paisa) +
                '</strong></div><div class="cart-total"><span>Shipping</span><strong>' +
                money(o.shipping_paisa || 0) +
                '</strong></div><div class="cart-total"><span>Order total</span><strong>' +
                money(o.total_paisa) +
                "</strong></div></article>",
            )
            .join("")
        : '<section class="ui-card empty-state"><h2>Your orders will appear here</h2><p>Browse the marketplace and find your next favourite.</p><a class="ui-button" href="/products.html">Explore products</a></section>';
    } catch (err) {
      box.innerHTML =
        '<section class="ui-card"><p>' +
        E(err.message) +
        '</p><a class="ui-button" href="/signin.html?next=/profile.html">Sign in</a></section>';
    }
  }
  box.addEventListener("click", async (e) => {
    const handoff = e.target.closest("[data-chat-handoff-item]");
    if (handoff) {
      const itemId = Number(handoff.dataset.chatHandoffItem);
      if (window.BongoraMarketplaceChat?.handoffOrder) {
        window.BongoraMarketplaceChat.handoffOrder(itemId);
      } else {
        location.href = "/chat.html?store=" + encodeURIComponent(handoff.dataset.chatHandoffStore);
      }
      return;
    }
    const h = e.target.closest("[data-history]");
    if (h) {
      const panel = document.getElementById("history-" + h.dataset.history);
      if (!panel.hidden) {
        panel.hidden = true;
        h.setAttribute("aria-expanded", "false");
        return;
      }
      h.disabled = true;
      panel.hidden = false;
      panel.textContent = "Loading history…";
      try {
        const d = await api("/api/orders/history?item_id=" + h.dataset.history);
        panel.innerHTML = d.history.length
          ? "<ol>" +
            d.history
              .map(
                (s) =>
                  "<li><strong>" +
                  E(s.new_status) +
                  "</strong><br><small>" +
                  E(stamp(s.created_at)) +
                  " · " +
                  E(s.actor_role || "Recorded") +
                  "</small></li>",
              )
              .join("") +
            "</ol>"
          : "<p>No changes recorded yet.</p>";
        panel.innerHTML += (d.shipments || [])
          .map(
            (s) =>
              "<p>" +
              E(s.courier_name) +
              " · " +
              E(s.tracking_number) +
              "<br><small>" +
              E(stamp(s.created_at)) +
              "</small></p>",
          )
          .join("");
        h.setAttribute("aria-expanded", "true");
      } catch (err) {
        panel.textContent = err.message;
      } finally {
        h.disabled = false;
      }
      return;
    }
    const b = e.target.closest("[data-cancel]");
    if (b)
      confirmAction(
        "Cancel order item",
        '<p class="full-width">Cancel item #' +
          E(b.dataset.cancel) +
          "? Stock will be returned. Shipped items cannot be cancelled.</p>",
        async () => {
          await api("/api/orders/cancel", {
            item_id: Number(b.dataset.cancel),
          });
          await load();
        },
      );
  });
  load();
})();
