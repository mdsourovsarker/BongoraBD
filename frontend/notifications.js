"use strict";
(() => {
  const { api, esc: E } = BongoraOps,
    $ = (s) => document.querySelector(s);
  async function load() {
    const d = await api("/api/notifications");
    $("#notification-note").textContent = d.unread
      ? d.unread + " unread updates"
      : "You are up to date.";
    $("#notification-scope").textContent = d.scope;
    const f = $("#notification-preferences");
    f.elements.product_alerts.checked = !!d.preferences.product_alerts;
    f.elements.marketing_opt_in.checked = !!d.preferences.marketing_opt_in;
    $("#notification-list").innerHTML = d.notifications.length
      ? d.notifications
          .map(
            (n) =>
              '<article class="address-card' +
              (!n.read_at ? " default" : "") +
              '"><h3>' +
              E(n.title) +
              "</h3><p>" +
              E(n.created_at) +
              '</p><a class="ui-secondary" href="' +
              E(n.url) +
              '">Open</a> ' +
              (!n.read_at
                ? '<button class="ui-secondary" data-read="' +
                  n.id +
                  '">Mark as read</button>'
                : "<small>Read</small>") +
              "</article>",
          )
          .join("")
      : "<p>No updates yet.</p>";
    $("#notification-watches").innerHTML = d.watches
      .map(
        (w) =>
          "<p>" +
          E(w.name) +
          ' <button class="ui-secondary" data-unwatch="' +
          w.product_id +
          '">Stop watching</button></p>',
      )
      .join("");
    document.querySelectorAll("[data-read]").forEach(
      (b) =>
        (b.onclick = () =>
          run(async () => {
            await api("/api/notifications/read", {
              id: Number(b.dataset.read),
            });
            await load();
          })),
    );
    document.querySelectorAll("[data-unwatch]").forEach(
      (b) =>
        (b.onclick = () =>
          run(async () => {
            await api("/api/notifications/watch", {
              product_id: Number(b.dataset.unwatch),
              enabled: false,
            });
            await load();
          })),
    );
  }
  async function run(fn) {
    try {
      await fn();
    } catch (e) {
      $("#notification-note").textContent = e.message;
    }
  }
  $("#refresh-notifications").onclick = () => run(load);
  $("#notification-preferences").onsubmit = (e) => {
    e.preventDefault();
    run(async () => {
      const f = e.target;
      await api("/api/notifications/preferences", {
        product_alerts: f.elements.product_alerts.checked,
        marketing_opt_in: f.elements.marketing_opt_in.checked,
      });
      await load();
    });
  };
  run(load);
})();
