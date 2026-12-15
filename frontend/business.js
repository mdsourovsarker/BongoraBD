"use strict";
(() => {
  const {
      api,
      esc: E,
      money,
      metric,
      chip,
      dialog,
      confirmAction,
    } = BongoraOps,
    $ = (s) => document.querySelector(s);
  let me,
    model,
    tab = "overview",
    filters = {},
    seq = 0;
  const note = (s) => ($("#business-note").textContent = s?.message || s || "");
  const paidState = (c) =>
    c.due_paisa
      ? c.manual_paid_paisa + c.withheld_paisa
        ? "partial"
        : "due"
      : c.earned_paisa
        ? "paid"
        : "clear";
  async function overview() {
    const n = ++seq;
    const d = await api(
      "/api/business/overview?" + new URLSearchParams(filters),
    );
    if (n !== seq) return;
    model = d;
    const admin = me.role === "admin";
    $("#business-title").textContent = admin
      ? "Marketplace control"
      : "My business profile";
    $("#business-identity").textContent =
      me.fullname + " · " + (admin ? "All sellers" : "Private seller overview");
    let hero = $("#business-hero");
    if (!hero) {
      hero = document.createElement("section");
      hero.id = "business-hero";
      hero.className = "profile-hero business-compact";
      $(".services-nav").before(hero);
    }
    const store = !admin ? d.stores[0] : null;
    hero.innerHTML =
      '<div class="profile-cover">' +
      (store?.banner || d.profile_media?.cover
        ? '<img src="/uploads/' +
          encodeURIComponent(store?.banner || d.profile_media.cover) +
          '" alt="Cover">'
        : "") +
      '<button class="ui-secondary" data-brand="' +
      (admin ? "cover" : "banner") +
      '">Change banner</button></div><div class="profile-identity"><button class="profile-avatar" data-brand="avatar" aria-label="Change profile image">' +
      (store?.avatar || d.profile_media?.avatar
        ? '<img src="/uploads/' +
          encodeURIComponent(store?.avatar || d.profile_media.avatar) +
          '" alt="Profile image">'
        : E((store?.name || me.fullname).charAt(0))) +
      "</button><div><h2 data-no-translate>" +
      E(store?.name || me.fullname) +
      '</h2><p class="subtext">' +
      E(
        store?.about ||
          "BongoraBD administration · sellers, orders and commission",
      ) +
      "</p></div>" +
      (store
        ? '<div class="inline-actions"><a class="ui-button" href="/store.html?id=' +
          store.id +
          '">View public store</a><button class="ui-secondary" data-request-store>Request store changes</button></div>'
        : "") +
      "</div>";
    hero
      .querySelectorAll("[data-brand]")
      .forEach((b) => (b.onclick = () => upload(b.dataset.brand, store?.id)));
    $("#business-content").innerHTML =
      '<section class="ui-card"><form class="filter-bar" id="business-filters">' +
      (admin
        ? '<label>Seller<select name="store"><option value="">All sellers</option>' +
          d.store_options
            .map(
              (s) => '<option value="' + s.id + '">' + E(s.name) + "</option>",
            )
            .join("") +
          "</select></label>"
        : "") +
      '<label>Category / sector<input name="category" list="business-categories"><datalist id="business-categories">' +
      [...new Set(d.products.map((p) => p.category))]
        .map((c) => '<option value="' + E(c) + '">')
        .join("") +
      '</datalist></label><label>Status<select name="status"><option value="">All statuses</option>' +
      ["placed", "processing", "shipped", "delivered", "cancelled"]
        .map((s) => "<option>" + s + "</option>")
        .join("") +
      '</select></label><label>From<input type="date" name="from"></label><label>To<input type="date" name="to"></label><label>Commission<select name="payment"><option value="">All balances</option><option value="due">Outstanding</option><option value="partial">Partially paid</option><option value="paid">No outstanding</option></select></label><button class="ui-button">Filter</button><button class="ui-secondary" type="button" id="clear-business">Reset</button></form><p class="ui-note">' +
      E(d.scope) +
      '</p></section><div class="stat-grid">' +
      metric("Stores shown", d.stores.length) +
      metric(
        "Seller orders",
        d.stores.reduce((n, s) => n + s.order_count, 0),
        "Per-seller distinct orders; multi-vendor orders count once per seller",
      ) +
      metric(
        "Commission outstanding",
        money(d.stores.reduce((n, s) => n + s.commission.due_paisa, 0)),
        "All-time; not limited by order date/status",
      ) +
      metric(
        "Official rate",
        "5%",
        "New order merchandise; historical snapshots retained",
      ) +
      '</div><section class="ui-card"><h2>Seller performance & commission</h2><div class="op-table-wrap"><table class="op-table"><thead><tr><th>Seller / products</th><th>Orders</th><th>Commission earned</th><th>Withheld</th><th>Paid separately</th><th>Due / credit</th><th>Statement</th></tr></thead><tbody>' +
      d.stores
        .map(
          (s) =>
            '<tr><td><a href="/store.html?id=' +
            s.id +
            '"><strong>' +
            E(s.name) +
            "</strong></a><br>" +
            s.product_count +
            " total products · " +
            E(s.category) +
            "</td><td>" +
            s.order_count +
            "</td><td>" +
            money(s.commission.earned_paisa) +
            "</td><td>" +
            money(s.commission.withheld_paisa) +
            "</td><td>" +
            money(s.commission.manual_paid_paisa) +
            "</td><td>" +
            money(s.commission.due_paisa) +
            "<br>" +
            chip(paidState(s.commission)) +
            (s.commission.credit_paisa
              ? "<br>Credit " + money(s.commission.credit_paisa)
              : "") +
            '</td><td><div class="inline-actions"><a class="ui-secondary" href="/api/business/statement?store=' +
            s.id +
            '" target="_blank" rel="noopener">Statement</a><a class="ui-secondary" href="/api/business/statement?store=' +
            s.id +
            '&format=pdf">PDF</a>' +
            (admin && s.commission.due_paisa
              ? '<button class="ui-button" data-receipt="' +
                s.id +
                '">Record payment</button>'
              : "") +
            "</div></td></tr>",
        )
        .join("") +
      '</tbody></table></div></section><section class="ui-card"><h2>Order progress by seller</h2><a class="ui-secondary" href="/api/pro/export?kind=orders&' +
      E(new URLSearchParams(filters).toString()) +
      '">Export orders CSV (max 10,000 rows)</a><div class="op-table-wrap"><table class="op-table"><thead><tr><th>Store</th><th>Status</th><th>Distinct orders</th><th>Items</th><th>Gross merchandise</th><th>Posted refunds</th><th>Net after refunds</th></tr></thead><tbody>' +
      d.groups
        .map(
          (g) =>
            "<tr><td>" +
            E(g.store_name) +
            "</td><td>" +
            chip(g.status) +
            "</td><td>" +
            g.order_count +
            "</td><td>" +
            g.item_count +
            "</td><td>" +
            money(g.amount_paisa) +
            "</td><td>" +
            money(g.refund_paisa) +
            "</td><td>" +
            money(g.amount_paisa - g.refund_paisa) +
            "</td></tr>",
        )
        .join("") +
      '</tbody></table></div></section><section class="ui-card"><h2>Product sectors</h2><div class="op-table-wrap"><table class="op-table"><thead><tr><th>Store</th><th>Category / sector</th><th>Approval status</th><th>Products</th></tr></thead><tbody>' +
      d.products
        .map(
          (p) =>
            "<tr><td>" +
            E(
              d.stores.find((s) => s.id === p.store_id)?.name ||
                "#" + p.store_id,
            ) +
            "</td><td>" +
            E(p.category) +
            "</td><td>" +
            chip(p.status) +
            "</td><td>" +
            p.count +
            "</td></tr>",
        )
        .join("") +
      '</tbody></table></div></section><section class="ui-card"><h2>Commission payment history</h2><a class="ui-secondary" href="/api/pro/export?kind=receipts&store=' +
      E(filters.store || "") +
      '">Export receipts CSV (all-time, max 10,000)</a><div class="op-table-wrap"><table class="op-table"><thead><tr><th>Receipt</th><th>Store</th><th>Date</th><th>Amount</th><th>Method / reference</th></tr></thead><tbody>' +
      d.receipts
        .filter((r) => d.stores.some((s) => s.id === r.store_id))
        .map(
          (r) =>
            "<tr><td>#" +
            r.id +
            "</td><td>#" +
            r.store_id +
            "</td><td>" +
            E(r.payment_date) +
            "</td><td>" +
            money(r.amount_paisa) +
            "</td><td>" +
            E(r.method) +
            " · " +
            E(r.reference) +
            (r.reversal_reason
              ? "<br><strong>Reversed</strong> " + E(r.reversal_reason)
              : admin
                ? '<br><button class="ui-secondary" data-reverse="' +
                  r.id +
                  '">Reverse incorrect entry</button>'
                : "") +
            "</td></tr>",
        )
        .join("") +
      "</tbody></table></div></section>";
    document.querySelectorAll("[data-reverse]").forEach(
      (b) =>
        (b.onclick = () =>
          confirmAction(
            "Reverse commission receipt #" + b.dataset.reverse,
            '<p class="ui-note full-width">The original entry remains in history. Record the correct payment separately after reversal.</p><label class="full-width">Reason<textarea name="reason" required minlength="10" maxlength="500"></textarea></label>',
            async (v) => {
              await api("/api/pro/receipt-reverse", {
                receipt_id: Number(b.dataset.reverse),
                reason: v.reason,
              });
              await overview();
            },
          )),
    );
    const form = $("#business-filters");
    for (const [k, v] of Object.entries(filters))
      if (form.elements[k]) form.elements[k].value = v;
    form.onsubmit = (e) => {
      e.preventDefault();
      filters = Object.fromEntries(new FormData(form));
      overview().catch(note);
    };
    $("#clear-business").onclick = () => {
      filters = {};
      overview().catch(note);
    };
    document
      .querySelectorAll("[data-receipt]")
      .forEach((b) => (b.onclick = () => receipt(Number(b.dataset.receipt))));
  }
  function receipt(sid) {
    const requestKey = crypto.randomUUID();
    const s = model.stores.find((s) => s.id === sid);
    confirmAction(
      "Record actual commission payment",
      '<p class="full-width ui-note">Outstanding ' +
        money(s.commission.due_paisa) +
        '. Record only money received outside BongoraBD. Already withheld fees cannot be collected again.</p><label>Amount (BDT)<input name="amount" type="number" min="0.01" max="' +
        s.commission.due_paisa / 100 +
        '" step="0.01" required></label><label>Payment date<input name="payment_date" type="date" required value="' +
        new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
          .toISOString()
          .slice(0, 10) +
        '"></label><label>Method<input name="method" maxlength="60" required placeholder="Cash / bank / mobile payment"></label><label>Reference<input name="reference" minlength="3" maxlength="120" required></label>',
      async (v) => {
        await api("/api/business/receipt", {
          store_id: sid,
          amount_paisa: Math.round(Number(v.amount) * 100),
          payment_date: v.payment_date,
          method: v.method,
          reference: v.reference,
          request_key: requestKey,
        });
        await overview();
      },
    );
  }
  async function notices() {
    ++seq;
    const d = await api("/api/business/notices");
    const unread = d.notices.filter((n) => !n.read_at).length;
    $("#notice-count").textContent =
      me.role === "seller" && unread ? "(" + unread + " unread)" : "";
    $("#business-content").innerHTML =
      '<section class="ui-card"><div class="page-heading"><h2>Seller notices</h2>' +
      (me.role === "admin"
        ? '<button class="ui-button" id="compose-notice">Send notice</button>'
        : "") +
      "</div>" +
      d.notices
        .map(
          (n) =>
            '<article class="address-card ' +
            (!n.read_at && me.role === "seller" ? "default" : "") +
            '"><div class="inline-actions"><h3>' +
            E(n.title) +
            "</h3>" +
            (me.role === "seller" && !n.read_at
              ? '<span class="status-chip">Unread</span>'
              : "") +
            '</div><p style="white-space:pre-wrap">' +
            E(n.body) +
            '</p><p class="ui-note">' +
            E(n.created_at) +
            " · " +
            E(n.reference) +
            "</p>" +
            (me.role === "admin"
              ? "<details><summary>" +
                n.read_count +
                " / " +
                n.recipient_count +
                " read</summary>" +
                n.recipients
                  .map(
                    (r) =>
                      "<p>" +
                      E(r.name) +
                      " · " +
                      (r.read_at ? "Read " + E(r.read_at) : "Unread") +
                      "</p>",
                  )
                  .join("") +
                "</details>"
              : !n.read_at
                ? '<button class="ui-secondary" data-notice-read="' +
                  n.id +
                  '">Mark as read</button>'
                : "<small>Read " + E(n.read_at) + "</small>") +
            "</article>",
        )
        .join("") +
      "</section>";
    $("#compose-notice")?.addEventListener("click", compose);
    document.querySelectorAll("[data-notice-read]").forEach(
      (b) =>
        (b.onclick = async () => {
          try {
            await api("/api/business/notice-read", {
              notice_id: Number(b.dataset.noticeRead),
            });
            await notices();
          } catch (e) {
            note(e);
          }
        }),
    );
  }
  async function compose() {
    const stores = (await api("/api/business/overview")).stores;
    const d = dialog(
      "Notice to sellers",
      '<form class="modal-form"><label class="full-width">Audience<select name="audience"><option value="all">All current approved sellers</option><option value="selected">Selected sellers</option></select></label><label class="full-width">Select sellers<select name="stores" multiple size="5">' +
        stores
          .map((s) => '<option value="' + s.id + '">' + E(s.name) + "</option>")
          .join("") +
        '</select></label><label class="full-width">Title<input name="title" required minlength="3" maxlength="160"></label><label class="full-width">Message<textarea name="body" required minlength="3" maxlength="4000"></textarea></label><label class="full-width">Order/payment reference (optional)<input name="reference" maxlength="120"></label><p class="ui-note full-width" data-error></p><button type="submit" class="ui-button full-width">Send notice</button></form>',
    );
    d.querySelector("form").onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target,
        b = f.querySelector("button");
      const recipients =
        f.elements.audience.value === "all"
          ? "all"
          : [...f.elements.stores.selectedOptions].map((o) => Number(o.value));
      if (!recipients.length) {
        d.querySelector("[data-error]").textContent =
          "Select at least one seller";
        return;
      }
      if (
        !confirm(
          "Send this notice to " +
            (recipients === "all"
              ? "all current sellers"
              : recipients.length + " selected sellers") +
            "?",
        )
      )
        return;
      b.disabled = true;
      try {
        await api("/api/business/notice", {
          title: f.elements.title.value,
          body: f.elements.body.value,
          reference: f.elements.reference.value,
          stores: recipients,
        });
        d.close();
        await notices();
      } catch (err) {
        d.querySelector("[data-error]").textContent = err.message;
        b.disabled = false;
      }
    };
  }
  async function control() {
    ++seq;
    const d = await api("/api/pro/control"),
      sessions = await api("/api/pro/sessions");
    const admin = me.role === "admin";
    $("#business-content").innerHTML =
      '<section class="ui-card"><h2>Operations queue</h2><p class="ui-note">' +
      E(d.limits) +
      '</p><div class="inline-actions"><a class="ui-button" href="/orders.html">Orders & tracking</a><a class="ui-secondary" href="/service-center.html">Support conversations</a><a class="ui-secondary" href="/finance.html">COD & payouts</a></div></section><section class="ui-card"><h2>Low stock products & variants</h2><div class="op-table-wrap"><table class="op-table"><thead><tr><th>Product / SKU</th><th>Stock</th><th>Status</th></tr></thead><tbody>' +
      d.low_stock
        .map(
          (p) =>
            "<tr><td>" +
            E(p.name) +
            "</td><td>" +
            p.stock +
            "</td><td>" +
            E(p.status) +
            "</td></tr>",
        )
        .join("") +
      d.low_variants
        .map(
          (v) =>
            "<tr><td>" +
            E(v.name) +
            " / " +
            E(v.sku) +
            "</td><td>" +
            v.stock +
            "</td><td>Variant</td></tr>",
        )
        .join("") +
      '</tbody></table></div></section><section class="ui-card"><h2>Support & return triage</h2>' +
      d.tickets
        .map(
          (t) =>
            '<article class="address-card"><h3>#' +
            t.id +
            " " +
            E(t.subject) +
            "</h3><p>" +
            E(t.kind) +
            " · " +
            E(t.status) +
            " · " +
            E(t.priority || "normal") +
            " · " +
            E(
              d.agents.find((a) => a.id === t.agent_id)?.fullname ||
                "Unassigned",
            ) +
            "</p>" +
            (admin
              ? '<button class="ui-secondary" data-triage="' +
                t.id +
                '">Assign / priority</button>'
              : "") +
            (admin &&
            t.kind === "refund" &&
            ["approved", "resolved"].includes(t.status)
              ? d.inspections.some((i) => i.ticket_id === t.id)
                ? "<p>Return inspection recorded</p>"
                : '<button class="ui-secondary" data-inspect="' +
                  t.id +
                  '">Inspect returned stock</button>'
              : "") +
            "</article>",
        )
        .join("") +
      '</section><section class="ui-card"><h2>My active sessions</h2><p class="ui-note">Revoking the current session signs you out. Session tokens are never displayed.</p>' +
      sessions.sessions
        .map(
          (s) =>
            "<p>Session #" +
            s.id +
            " · expires " +
            E(new Date(s.expires_at * 1000).toLocaleString()) +
            ' <button class="ui-secondary" data-revoke="' +
            s.id +
            '">Revoke</button></p>',
        )
        .join("") +
      "</section>" +
      (admin
        ? '<section class="ui-card"><h2>Backup monitoring</h2><p>' +
          E(
            d.backup_status.ok
              ? "Latest backup verified: " + d.backup_status.checked_at
              : d.backup_status.error || "No verified result",
          ) +
          '</p><p class="ui-note">Check the recorded date. A successful old backup does not confirm the scheduler is currently running.</p></section><section class="ui-card"><h2>Admin two-factor authentication</h2><p>Authenticator: ' +
          (d.mfa_enabled ? "Enabled" : "Not enabled") +
          '</p><button class="ui-secondary" id="mfa-manage">' +
          (d.mfa_enabled ? "Disable MFA" : "Set up authenticator") +
          '</button></section><section class="ui-card"><h2>Audit history</h2><form id="audit-search" class="filter-bar"><label>Event / actor / target<input name="q" maxlength="100"></label><button class="ui-button">Search</button></form><p class="ui-note">Latest 100 matches. Actor identifiers refer to recorded user IDs.</p><div id="audit-results"></div></section>'
        : "");
    document.querySelectorAll("[data-revoke]").forEach(
      (b) =>
        (b.onclick = () =>
          confirmAction(
            "Revoke session",
            '<p class="full-width">Revoke this login session?</p>',
            async () => {
              await api("/api/pro/session-revoke", {
                id: Number(b.dataset.revoke),
              });
              await control();
            },
          )),
    );
    document.querySelectorAll("[data-triage]").forEach(
      (b) =>
        (b.onclick = () => {
          const t = d.tickets.find((t) => t.id === Number(b.dataset.triage));
          confirmAction(
            "Assign ticket #" + t.id,
            '<label>Priority<select name="priority">' +
              ["low", "normal", "high", "urgent"]
                .map(
                  (p) =>
                    "<option" +
                    (p === (t.priority || "normal") ? " selected" : "") +
                    ">" +
                    p +
                    "</option>",
                )
                .join("") +
              '</select></label><label>Agent<select name="agent"><option value="">Unassigned</option>' +
              d.agents
                .map(
                  (a) =>
                    '<option value="' +
                    a.id +
                    '"' +
                    (a.id === t.agent_id ? " selected" : "") +
                    ">" +
                    E(a.fullname) +
                    "</option>",
                )
                .join("") +
              "</select></label>",
            async (v) => {
              await api("/api/pro/triage", {
                ticket_id: t.id,
                priority: v.priority,
                agent_id: v.agent ? Number(v.agent) : null,
              });
              await control();
            },
          );
        }),
    );
    document.querySelectorAll("[data-inspect]").forEach(
      (b) =>
        (b.onclick = () =>
          confirmAction(
            "Inspect returned inventory",
            '<label>Decision<select name="decision"><option value="no">Do not restock</option><option value="yes">Inspected and safe to restock</option></select></label><label class="full-width">Inspection reason<textarea name="reason" minlength="10" maxlength="500" required></textarea></label>',
            async (v) => {
              await api("/api/pro/return-inspect", {
                ticket_id: Number(b.dataset.inspect),
                restock: v.decision === "yes",
                reason: v.reason,
              });
              await control();
            },
          )),
    );
    if (admin) {
      $("#mfa-manage").onclick = async () => {
        if (d.mfa_enabled) {
          await confirmAction(
            "Disable admin MFA",
            '<label>Current password<input name="password" type="password" autocomplete="current-password" required></label><label>Authenticator or recovery code<input name="code" autocomplete="one-time-code" required></label>',
            async (v) => {
              await api("/api/admin-mfa/disable", v);
              location.href = "/admin-login.html";
            },
          );
          return;
        }
        const dlg = dialog(
          "Set up admin authenticator",
          '<p class="ui-note">Use a trusted authenticator app. Keep the setup secret and recovery codes private. Server time must be accurate. Enabling revokes all current sessions.</p><form class="modal-form"><label>Current password<input name="password" type="password" autocomplete="current-password" required></label><button class="ui-button" type="submit">Generate setup secret</button><p class="ui-note full-width" data-error></p></form>',
        );
        const f = dlg.querySelector("form");
        f.onsubmit = async (e) => {
          e.preventDefault();
          const password = f.elements.password.value;
          try {
            const setup = await api("/api/admin-mfa/setup", { password });
            f.innerHTML =
              '<p class="full-width">Add a time-based account named BongoraBD in your authenticator. Secret: <code data-no-translate style="overflow-wrap:anywhere">' +
              E(setup.secret) +
              '</code></p><label>Current authenticator code<input name="code" inputmode="numeric" autocomplete="one-time-code" required pattern="[0-9]{6}"></label><button class="ui-button" type="submit">Enable MFA</button><p class="ui-note full-width" data-error></p>';
            f.onsubmit = async (ev) => {
              ev.preventDefault();
              try {
                const r = await api("/api/admin-mfa/enable", {
                  password,
                  code: f.elements.code.value,
                });
                f.innerHTML =
                  '<p class="full-width">' +
                  E(r.message) +
                  '</p><pre class="full-width" data-no-translate>' +
                  r.recovery_codes.map(E).join("\n") +
                  '</pre><a class="ui-button" href="/admin-login.html">I saved my codes — sign in</a>';
              } catch (err) {
                f.querySelector("[data-error]").textContent = err.message;
              }
            };
          } catch (err) {
            f.querySelector("[data-error]").textContent = err.message;
          }
        };
      };
      const load = async (q) => {
        const r = await api("/api/pro/audit?" + new URLSearchParams({ q }));
        $("#audit-results").innerHTML =
          '<div class="op-table-wrap"><table class="op-table"><thead><tr><th>Event</th><th>Actor</th><th>Target</th><th>Date</th></tr></thead><tbody>' +
          r.events
            .map(
              (e) =>
                "<tr><td>" +
                E(e.event) +
                "</td><td>" +
                E(e.actor) +
                "</td><td>" +
                e.target_id +
                "</td><td>" +
                E(e.created_at) +
                "</td></tr>",
            )
            .join("") +
          "</tbody></table></div>";
      };
      $("#audit-search").onsubmit = (e) => {
        e.preventDefault();
        load(e.target.elements.q.value).catch(note);
      };
      await load("");
    }
  }
  function upload(kind, sid) {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/png,image/jpeg,image/webp";
    input.onchange = async () => {
      const f = input.files[0];
      if (!f) return;
      if (f.size > 1000000) {
        note("Choose an image smaller than 1 MB");
        return;
      }
      try {
        const encoded = await new Promise((resolve, reject) => {
          const r = new FileReader();
          r.onload = () => resolve(String(r.result).split(",")[1]);
          r.onerror = reject;
          r.readAsDataURL(f);
        });
        await api(
          me.role === "admin"
            ? "/api/business/profile-media"
            : "/api/business/branding",
          {
            kind,
            store_id: sid,
            expected_image:
              me.role === "admin"
                ? model.profile_media?.[kind] || ""
                : model.stores.find((s) => s.id === sid)?.[kind] || "",
            image_base64: encoded,
          },
        );
        await overview();
      } catch (e) {
        note(e);
      }
    };
    input.click();
  }
  document.querySelectorAll("[data-business-tab]").forEach(
    (b) =>
      (b.onclick = () => {
        tab = b.dataset.businessTab;
        (tab === "overview"
          ? overview()
          : tab === "control"
            ? control()
            : notices()
        ).catch(note);
      }),
  );
  (async () => {
    try {
      me = (await api("/api/me")).user;
      if (!me || !["admin", "seller"].includes(me.role)) {
        note("Admin or seller sign-in required");
        return;
      }
      $("#business-back").href = "/" + me.role + ".html";
      await overview();
      const data = await api("/api/business/notices");
      if (me.role === "seller")
        $("#notice-count").textContent = data.notices.filter((n) => !n.read_at)
          .length
          ? "(" + data.notices.filter((n) => !n.read_at).length + " unread)"
          : "";
      setInterval(async () => {
        if (document.visibilityState !== "visible" || me.role !== "seller")
          return;
        try {
          const d = await api("/api/business/notices");
          const c = d.notices.filter((n) => !n.read_at).length;
          $("#notice-count").textContent = c ? "(" + c + " unread)" : "";
        } catch {}
      }, 30000);
    } catch (e) {
      note(e);
    }
  })();
})();
