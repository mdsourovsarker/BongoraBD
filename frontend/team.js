"use strict";
(() => {
  const {
      api,
      esc: E,
      dialog,
      confirmAction,
      money,
      chip,
      metric,
    } = BongoraOps,
    $ = (s) => document.querySelector(s);
  let self,
    perms = [],
    catalog,
    employeePage = 1,
    employeeQuery = "",
    view = "profile",
    drawRevision = 0;
  const note = (s) => {
    const n = $("#team-note") || $("#request-note");
    if (n) n.textContent = s?.message || s || "";
  };
  const languagePicker = document.querySelector("body>.language-picker");
  if (languagePicker)
    document.querySelector(".team-header nav")?.append(languagePicker);
  const can = (p) => self?.owner || perms.includes(p);
  const roleLabel = (k) =>
    ({
      co_admin: "Co-admin",
      seo_specialist: "SEO Specialist",
      marketing_manager: "Marketing Manager",
      order_manager: "Order Manager",
      support_agent: "Support Agent",
      catalog_manager: "Catalogue Manager",
      finance_viewer: "Finance Viewer",
      custom: "Custom",
    })[k] || k;
  const plain = (s) => E(String(s ?? ""));
  const blank = (text) => '<p class="team-empty">' + plain(text) + "</p>";
  let requestPage = 1,
    requestGeneration = 0,
    requestTimer;
  function photo(name, alt, cls = "") {
    return name
      ? '<img class="' +
          cls +
          '" src="/uploads/' +
          encodeURIComponent(name) +
          '" alt="' +
          E(alt) +
          '">'
      : "";
  }
  function card(title, body) {
    return (
      '<section class="ui-card"><h2>' +
      plain(title) +
      "</h2>" +
      body +
      "</section>"
    );
  }
  async function requests() {
    const generation = ++requestGeneration;
    const identity = await api("/api/me"),
      me = identity.user;
    if (!me) throw Error("Sign in required");
    const staff = identity.staff;
    const reviewer =
      me.role === "admin" || staff?.permissions.includes("store_review");
    document
      .querySelectorAll("[data-link-role]")
      .forEach(
        (a) => (a.hidden = !a.dataset.linkRole.split(",").includes(me.role)),
      );
    $("[data-request-store]").hidden = me.role !== "seller";
    const filter = $("#request-filter");
    const data = await api(
      "/api/store-changes?" +
        new URLSearchParams({
          page: requestPage,
          q: filter.elements.q.value,
          status: filter.elements.status.value,
        }),
    );
    if (generation !== requestGeneration) return;
    const paint = () => {
      const q = filter.elements.q.value.trim().toLowerCase(),
        status = filter.elements.status.value;
      const rows = data.requests.filter(
        (r) =>
          (!status || r.status === status) &&
          (!q ||
            [r.id, r.store_name, r.reason].join(" ").toLowerCase().includes(q)),
      );
      $("#store-request-list").innerHTML =
        rows
          .map((r) => {
            const old = JSON.parse(r.previous_json),
              next = JSON.parse(r.proposed_json);
            const info = (o) =>
              "<strong>" +
              E(o.name) +
              "</strong><p>" +
              E(o.category) +
              "</p><p>" +
              E(o.about) +
              "</p>";
            return (
              '<article class="ui-card"><div class="page-heading"><h2>Request #' +
              r.id +
              " · " +
              E(r.store_name) +
              "</h2>" +
              chip(r.status) +
              '</div><div class="request-comparison"><div><small>Current at submission</small><p>' +
              info(old) +
              "</p></div><div><small>Requested details</small><p>" +
              info(next) +
              '</p></div></div><h3>Seller’s reason</h3><p class="request-reason">' +
              E(r.reason) +
              '</p><p class="subtext">Submitted by ' +
              E(r.requester_name) +
              " · " +
              E(r.created_at) +
              "</p>" +
              (r.reviewed_at
                ? "<p>Review: " +
                  E(r.review_note || r.status) +
                  " · " +
                  E(r.reviewer_name || "Authorized reviewer") +
                  " · " +
                  E(r.reviewed_at) +
                  "</p>"
                : "") +
              (r.status === "pending"
                ? '<div class="inline-actions">' +
                  (reviewer
                    ? '<button class="ui-button" data-review-store="' +
                      r.id +
                      '" data-decision="approved">Approve changes</button><button class="ui-secondary" data-review-store="' +
                      r.id +
                      '" data-decision="rejected">Reject request</button>'
                    : '<button class="ui-secondary" data-withdraw="' +
                      r.id +
                      '">Withdraw request</button>') +
                  "</div>"
                : "") +
              "</article>"
            );
          })
          .join("") || blank("No matching change requests.");
      note(
        "Page " +
          data.page +
          " of " +
          data.pages +
          " · " +
          data.total +
          " matching requests",
      );
      $("#request-previous").disabled = data.page <= 1;
      $("#request-next").disabled = data.page >= data.pages;
      $("#store-request-list").onclick = (e) => {
        const b = e.target.closest("[data-review-store],[data-withdraw]");
        if (!b) return;
        const id = Number(b.dataset.reviewStore || b.dataset.withdraw);
        if (b.dataset.withdraw) {
          confirmAction(
            "Withdraw request #" + id,
            '<p class="full-width">Your current store details will remain unchanged.</p>',
            async () => {
              await api("/api/store-changes/withdraw", { request_id: id });
              await requests();
            },
          );
          return;
        }
        const decision = b.dataset.decision;
        confirmAction(
          decision === "approved"
            ? "Approve store identity changes"
            : "Reject store request",
          '<p class="full-width">Request #' +
            id +
            '. Review the previous and proposed details and the seller’s reason before deciding.</p><label class="full-width">Review note<textarea name="note" maxlength="500" ' +
            (decision === "rejected" ? 'required minlength="5"' : "") +
            "></textarea></label>",
          async (v) => {
            await api("/api/store-changes/review", {
              request_id: id,
              decision,
              note: v.note,
            });
            await requests();
          },
        );
      };
    };
    filter.onsubmit = (e) => e.preventDefault();
    filter.oninput = () => {
      clearTimeout(requestTimer);
      requestTimer = setTimeout(() => {
        requestPage = 1;
        requests().catch(note);
      }, 250);
    };
    filter.onchange = () => {
      clearTimeout(requestTimer);
      requestPage = 1;
      requests().catch(note);
    };
    $("#request-previous").onclick = () => {
      requestPage = Math.max(1, requestPage - 1);
      requests().catch(note);
    };
    $("#request-next").onclick = () => {
      requestPage++;
      requests().catch(note);
    };
    paint();
  }
  function password() {
    const d = dialog(
      "Change staff password",
      '<form class="modal-form"><label>Current password<input name="current_password" type="password" autocomplete="current-password" required></label><label>New password<input name="new_password" type="password" autocomplete="new-password" minlength="8" maxlength="128" required></label><p class="full-width ui-note" role="status"></p><button class="ui-button" type="submit">Change password & sign out</button></form>',
    );
    d.querySelector("form").onsubmit = async (e) => {
      e.preventDefault();
      try {
        await api(
          "/api/account/change-password",
          Object.fromEntries(new FormData(e.target)),
        );
        location.assign("/admin-login.html");
      } catch (err) {
        d.querySelector("[role=status]").textContent = err.message;
      }
    };
  }
  async function loadSelf() {
    self = await api("/api/team/self");
    perms = self.employee?.permissions || [];
    BongoraOps.staffPermissions = self.owner ? null : perms;
    document
      .querySelectorAll("[data-owner-only]")
      .forEach((n) => (n.hidden = !self.owner));
    $("[data-workspace]").hidden = !can("seo") && !can("marketing");
    $("[data-store-reviews]").hidden = !can("store_review");
    const u = self.user,
      e = self.employee,
      m = self.media;
    $("#team-profile").innerHTML =
      '<section class="profile-hero ' +
      (self.owner ? "business-compact" : "") +
      '"><div class="profile-cover">' +
      photo(m.cover, "Profile cover") +
      (!self.owner
        ? '<button class="ui-secondary" data-team-photo="cover">Change cover</button>'
        : "") +
      '</div><div class="profile-identity"><div class="profile-avatar">' +
      (photo(m.avatar, "Profile picture") || E(u.fullname.charAt(0))) +
      "</div><div><h1 data-no-translate>" +
      E(u.fullname) +
      "</h1><p data-no-translate>" +
      E(e?.title || "BongoraBD administrator") +
      '</p><div class="team-profile-meta"><span>' +
      E(e?.employee_code || "Primary administrator") +
      "</span><span>" +
      E(e?.department || "Administration") +
      "</span><span>" +
      E(roleLabel(e?.staff_role) || "Owner permissions") +
      '</span></div></div><div class="inline-actions">' +
      (!self.owner
        ? '<button class="ui-secondary" data-team-photo="avatar">Change photo</button><button class="ui-button" id="edit-staff-profile">Edit profile</button>'
        : '<a class="ui-button" href="/business.html">Admin profile</a>') +
      "</div></div></section>";
    if (e?.must_change_password) {
      $("#team-content").innerHTML = card(
        "Choose your own password",
        '<p>This account has a temporary password. Staff tools stay locked until you choose a new password.</p><button class="ui-button" data-change-password>Change temporary password</button>',
      );
      $("#team-tabs").replaceChildren();
      note("Password change required before using staff permissions.");
      return false;
    }
    $("#edit-staff-profile")?.addEventListener("click", () =>
      confirmAction(
        "Edit employee profile",
        '<label>Full name<input name="fullname" minlength="2" maxlength="100" required value="' +
          E(u.fullname) +
          '"></label><label>Phone<input name="phone" type="tel" maxlength="20" value="' +
          E(e.phone) +
          '"></label><p class="full-width">Job title, department and permissions are managed by the primary administrator.</p>',
        async (v) => {
          await api("/api/team/profile", v);
          await loadSelf();
          await show("profile");
        },
      ),
    );
    note(
      "Signed in as " +
        (self.owner ? "primary administrator" : roleLabel(e.staff_role)) +
        ". Access is checked by the server.",
    );
    return true;
  }
  function profile() {
    const u = self.user,
      e = self.employee;
    $("#team-content").innerHTML = card(
      "Private staff account",
      "<p>Email: " +
        E(u.email) +
        "</p>" +
        (e
          ? "<p>Phone: " +
            E(e.phone || "Not added") +
            "</p><p>Joined: " +
            E(e.created_at.slice(0, 10)) +
            "</p>"
          : "") +
        '<div class="permission-tags">' +
        (self.owner
          ? "<span>Primary administrator</span>"
          : perms
              .map(
                (p) => "<span>" + E(self.permission_labels[p] || p) + "</span>",
              )
              .join("")) +
        '</div><div class="inline-actions"><button class="ui-secondary" data-change-password>Change password</button>' +
        (!self.owner
          ? '<button class="ui-secondary" id="staff-mfa">' +
            (self.mfa_enabled ? "Manage MFA" : "Enable MFA") +
            "</button>"
          : "") +
        '</div><p class="ui-note">Profile images stay saved across logins. They change only after an explicit authorized replacement.</p>',
    );
    $("#staff-mfa")?.addEventListener("click", mfa);
  }
  async function employees() {
    const rev = ++drawRevision;
    const d = await api(
      "/api/team/users?" +
        new URLSearchParams({ q: employeeQuery, page: employeePage }),
    );
    if (rev !== drawRevision) return;
    catalog = d;
    $("#team-content").innerHTML = card(
      "Employees & access",
      '<div class="inline-actions"><button class="ui-button" id="create-employee">Create employee</button><span>' +
        d.total +
        ' employees</span></div><form class="filter-bar" id="employee-search"><label>Search employees<input type="search" name="q" value="' +
        E(employeeQuery) +
        '" placeholder="Name, email or employee code"></label><button class="ui-secondary" type="submit">Search</button></form><div class="team-grid">' +
        d.employees
          .map(
            (p) =>
              '<article class="ui-card"><div class="team-person">' +
              (photo(p.avatar, "Employee photo") ||
                '<span class="team-avatar">' +
                  E(p.fullname.charAt(0)) +
                  "</span>") +
              "<div><h3 data-no-translate>" +
              E(p.fullname) +
              "</h3><p>" +
              E(p.employee_code) +
              " · " +
              E(roleLabel(p.staff_role)) +
              "</p><p>" +
              E(p.title) +
              " · " +
              E(p.department) +
              "</p><p>" +
              E(p.email) +
              "</p>" +
              chip(p.active ? "active" : "suspended") +
              '</div></div><div class="permission-tags">' +
              p.permissions
                .map(
                  (k) => "<span>" + E(catalog.permissions[k] || k) + "</span>",
                )
                .join("") +
              '</div><div class="inline-actions"><button class="ui-button" data-edit-employee="' +
              p.user_id +
              '">Manage access</button><button class="ui-secondary" data-revoke-employee="' +
              p.user_id +
              '">Revoke sessions</button><button class="ui-secondary" data-reset-employee="' +
              p.user_id +
              '">Reset password</button></div></article>',
          )
          .join("") +
        "</div>" +
        (d.employees.length
          ? ""
          : blank(
              "No employee accounts yet. Create a dedicated account; existing customer and seller accounts will not be replaced.",
            )) +
        '<div class="pager"><button class="ui-secondary" data-staff-page="-1" ' +
        (employeePage === 1 ? "disabled" : "") +
        ">Previous</button><span>Page " +
        employeePage +
        '</span><button class="ui-secondary" data-staff-page="1" ' +
        (employeePage * 25 >= d.total ? "disabled" : "") +
        ">Next</button></div>",
    );
    $("#create-employee").onclick = () => editEmployee();
    $("#employee-search").onsubmit = (e) => {
      e.preventDefault();
      employeeQuery = e.target.elements.q.value;
      employeePage = 1;
      employees().catch(note);
    };
    $("#team-content").onclick = (e) => {
      const edit = e.target.closest("[data-edit-employee]"),
        revoke = e.target.closest("[data-revoke-employee]"),
        reset = e.target.closest("[data-reset-employee]"),
        pager = e.target.closest("[data-staff-page]");
      if (edit)
        editEmployee(
          d.employees.find(
            (x) => x.user_id === Number(edit.dataset.editEmployee),
          ),
        );
      if (revoke)
        confirmAction(
          "Revoke employee sessions",
          '<p class="full-width">This employee must sign in again.</p>',
          async () => {
            await api("/api/team/revoke", {
              user_id: Number(revoke.dataset.revokeEmployee),
            });
            note("Sessions revoked");
          },
        );
      if (reset)
        confirmAction(
          "Set temporary password",
          '<label>New temporary password<input name="password" type="password" minlength="8" maxlength="128" autocomplete="new-password" required></label><p class="full-width">Existing sessions will be revoked. The employee must change this password after signing in. Existing MFA remains enabled.</p>',
          async (v) => {
            await api("/api/team/reset-password", {
              user_id: Number(reset.dataset.resetEmployee),
              password: v.password,
            });
            note("Temporary password set; sessions revoked");
          },
        );
      if (pager) {
        employeePage += Number(pager.dataset.staffPage);
        employees().catch(note);
      }
    };
  }
  function editEmployee(p) {
    const d = dialog(
      p ? "Manage employee access" : "Create employee",
      '<form class="modal-form">' +
        (!p
          ? '<label>Full name<input name="fullname" required minlength="2" maxlength="100"></label><label>Work email<input name="email" type="email" required maxlength="254" autocomplete="off"></label><label>Temporary password<input name="password" type="password" required minlength="8" maxlength="128" autocomplete="new-password"></label>'
          : '<p class="full-width">' +
            E(p.email) +
            '</p><label>Full name<input name="fullname" required minlength="2" maxlength="100" value="' +
            E(p.fullname) +
            '"></label><label>Phone<input name="phone" type="tel" maxlength="20" value="' +
            E(p.phone || "") +
            '"></label>') +
        '<label>Job title<input name="title" maxlength="100" value="' +
        E(p?.title || "") +
        '"></label><label>Department<input name="department" maxlength="80" value="' +
        E(p?.department || "") +
        '"></label><label>Staff role<select name="staff_role" aria-label="Staff role">' +
        Object.keys(catalog.roles)
          .map(
            (k) =>
              '<option value="' +
              k +
              '"' +
              (k === (p?.staff_role || "co_admin") ? " selected" : "") +
              ">" +
              E(roleLabel(k)) +
              "</option>",
          )
          .join("") +
        "</select></label>" +
        (p
          ? '<label><input name="active" type="checkbox" ' +
            (p.active ? "checked" : "") +
            "> Account active</label>"
          : "") +
        '<fieldset class="full-width team-permissions"><legend>Allowed operations</legend>' +
        Object.entries(catalog.permissions)
          .map(
            ([k, label]) =>
              '<label><input name="permission" value="' +
              k +
              '" type="checkbox">' +
              E(label) +
              "</label>",
          )
          .join("") +
        '</fieldset><p class="ui-note full-width">Co-admin is a delegated employee role. Creating administrators, changing staff access, security settings and backups remain restricted to primary administrators.</p><p class="ui-note full-width" role="status"></p><button class="ui-button" type="submit">' +
        (p ? "Save access" : "Create employee account") +
        "</button></form>",
    );
    const f = d.querySelector("form"),
      set = (values) =>
        f
          .querySelectorAll("[name=permission]")
          .forEach((c) => (c.checked = values.includes(c.value)));
    set(p?.permissions || catalog.roles.co_admin);
    f.elements.staff_role.onchange = () =>
      set(catalog.roles[f.elements.staff_role.value]);
    f.onsubmit = async (e) => {
      e.preventDefault();
      const b = f.querySelector("[type=submit]");
      b.disabled = true;
      try {
        const v = Object.fromEntries(new FormData(f));
        delete v.permission;
        v.permissions = [
          ...f.querySelectorAll("[name=permission]:checked"),
        ].map((c) => c.value);
        if (p) {
          v.user_id = p.user_id;
          v.active = f.elements.active.checked;
        }
        const result = await api(
          p ? "/api/team/update" : "/api/team/create",
          v,
        );
        d.close();
        await employees();
        note(result.message);
      } catch (err) {
        f.querySelector("[role=status]").textContent = err.message;
        b.disabled = false;
      }
    };
  }
  async function products() {
    const d = await api("/api/admin/products");
    $("#team-content").innerHTML = card(
      "Product review",
      d.products
        .map(
          (p) =>
            '<article class="ui-card"><h3>' +
            E(p.name) +
            "</h3><p>#" +
            p.id +
            " · " +
            E(p.category) +
            " · " +
            chip(p.status) +
            "</p>" +
            (can("products_manage") && p.status === "pending"
              ? '<div class="inline-actions"><button class="ui-button" data-product="' +
                p.id +
                '" data-decision="approved">Approve product</button><button class="ui-secondary" data-product="' +
                p.id +
                '" data-decision="rejected">Reject product</button></div>'
              : "") +
            "</article>",
        )
        .join("") || blank("No products to display."),
    );
    $("#team-content").onclick = (e) => {
      const b = e.target.closest("[data-product]");
      if (!b) return;
      confirmAction(
        "Review product #" + b.dataset.product,
        '<label class="full-width">Reason<textarea name="reason" maxlength="500" ' +
          (b.dataset.decision === "rejected" ? 'required minlength="5"' : "") +
          "></textarea></label>",
        async (v) => {
          await api("/api/admin/product-review", {
            product_id: Number(b.dataset.product),
            decision: b.dataset.decision,
            reason: v.reason,
          });
          await products();
        },
      );
    };
  }
  async function sellers() {
    const d = await api("/api/admin/applications");
    $("#team-content").innerHTML = card(
      "Seller applications",
      d.applications
        .map(
          (p) =>
            '<article class="ui-card"><h3>' +
            E(p.shop) +
            "</h3><p>" +
            E(p.category) +
            " · " +
            chip(p.status) +
            "</p><p>" +
            E(p.about) +
            "</p>" +
            (can("sellers_manage") && p.status === "pending"
              ? '<button class="ui-button" data-seller="' +
                p.id +
                '" data-decision="approved">Approve seller</button> <button class="ui-secondary" data-seller="' +
                p.id +
                '" data-decision="rejected">Reject seller</button>'
              : "") +
            "</article>",
        )
        .join("") || blank("No applications."),
    );
    $("#team-content").onclick = (e) => {
      const b = e.target.closest("[data-seller]");
      if (!b) return;
      confirmAction(
        "Review seller application",
        '<p class="full-width">Application #' +
          b.dataset.seller +
          " will be " +
          E(b.dataset.decision) +
          ".</p>",
        async () => {
          await api("/api/admin/review", {
            application_id: Number(b.dataset.seller),
            decision: b.dataset.decision,
          });
          await sellers();
        },
      );
    };
  }
  async function support() {
    const d = await api("/api/tickets");
    $("#team-content").innerHTML = card(
      "Support inbox",
      d.tickets
        .map(
          (t) =>
            '<article class="ui-card"><h3>#' +
            t.id +
            " · " +
            E(t.subject) +
            "</h3><p>" +
            E(t.owner_name) +
            " · " +
            chip(t.status) +
            '</p><p class="ticket-body">' +
            E(t.messages.map((m) => m.fullname + ": " + m.body).join("\n\n")) +
            '</p><button class="ui-button" data-reply-ticket="' +
            t.id +
            '">Reply</button></article>',
        )
        .join("") || blank("No support tickets."),
    );
    $("#team-content").onclick = (e) => {
      const b = e.target.closest("[data-reply-ticket]");
      if (!b) return;
      confirmAction(
        "Reply to support #" + b.dataset.replyTicket,
        '<label class="full-width">Message<textarea name="body" minlength="3" maxlength="4000" required></textarea></label>',
        async (v) => {
          await api("/api/tickets/reply", {
            ticket_id: Number(b.dataset.replyTicket),
            body: v.body,
          });
          await support();
        },
      );
    };
  }
  async function finance() {
    const d = await api("/api/finance");
    $("#team-content").innerHTML = card(
      "Finance · assigned access",
      '<p>Actual transfers take place outside this application. Entries record verified collections and settlements.</p><div class="team-grid">' +
        d.balances
          .map((b) =>
            card(
              "Store #" + b.store_id,
              Object.entries(b)
                .filter(([k]) => k.endsWith("paisa"))
                .map(
                  ([k, v]) =>
                    "<p>" +
                    E(
                      {
                        gross_paisa: "Gross collected",
                        commission_paisa: "Commission",
                        net_paisa: "Net proceeds",
                        paid_paisa: "Paid payouts",
                        reserved_paisa: "Reserved payouts",
                        available_paisa: "Available balance",
                        commission_credit_paisa: "Commission credit",
                      }[k] || k,
                    ) +
                    ": " +
                    money(v) +
                    "</p>",
                )
                .join(""),
            ),
          )
          .join("") +
        "</div>" +
        card(
          "Ledger",
          d.entries
            .slice(0, 30)
            .map(
              (e) =>
                "<p>" +
                E(e.kind) +
                " · Gross " +
                money(e.gross_paisa) +
                " · Commission " +
                money(e.commission_paisa) +
                " · Net " +
                money(e.net_paisa) +
                " · " +
                E(e.reference || "") +
                "</p>",
            )
            .join("") || "No entries",
        ) +
        (can("finance_manage")
          ? card(
              "Collections",
              d.uncollected
                .map(
                  (i) =>
                    "<p>Order #" +
                    i.order_id +
                    " · Item #" +
                    i.id +
                    " · " +
                    money(i.line_total_paisa) +
                    ' <button class="ui-secondary" data-staff-collect="' +
                    i.id +
                    '">Record collection</button></p>',
                )
                .join("") || "No outstanding collections",
            ) +
            card(
              "Payout requests",
              d.payouts
                .map(
                  (p) =>
                    "<p>#" +
                    p.id +
                    " · " +
                    money(p.amount_paisa) +
                    " · " +
                    E(p.status) +
                    (p.status === "requested"
                      ? '<button class="ui-secondary" data-payout="' +
                        p.id +
                        '" data-status="approved">Approve</button> <button class="ui-secondary" data-payout="' +
                        p.id +
                        '" data-status="rejected">Reject</button>'
                      : p.status === "approved"
                        ? '<button class="ui-secondary" data-payout="' +
                          p.id +
                          '" data-status="paid">Record paid</button>'
                        : "") +
                    "</p>",
                )
                .join("") || "No requests",
            )
          : ""),
    );
    $("#team-content").onclick = (e) => {
      const c = e.target.closest("[data-staff-collect]"),
        p = e.target.closest("[data-payout]");
      if (!c && !p) return;
      confirmAction(
        c ? "Record actual COD collection" : "Update payout",
        '<label class="full-width">Reference<input name="reference" minlength="3" maxlength="120" required></label>',
        async (v) => {
          await api(
            c ? "/api/finance/collect" : "/api/finance/payout-status",
            c
              ? {
                  item_id: Number(c.dataset.staffCollect),
                  reference: v.reference,
                }
              : {
                  payout_id: Number(p.dataset.payout),
                  status: p.dataset.status,
                  reference: v.reference,
                },
          );
          await finance();
        },
      );
    };
  }
  async function notices() {
    const d = dialog(
      "Seller notice",
      '<form class="modal-form"><label class="full-width">Title<input name="title" minlength="3" maxlength="160" required></label><label class="full-width">Message<textarea name="body" minlength="3" maxlength="4000" required></textarea></label><label class="full-width">Recipients<select name="audience"><option value="all">All active sellers</option><option value="specific">Specific store IDs</option></select></label><label class="full-width">Store IDs (comma separated)<input name="stores" placeholder="1, 2"></label><p role="status" class="ui-note full-width"></p><button class="ui-button" type="submit">Publish notice</button></form>',
    );
    d.querySelector("form").onsubmit = async (e) => {
      e.preventDefault();
      try {
        const f = e.target;
        await api("/api/business/notice", {
          title: f.elements.title.value,
          body: f.elements.body.value,
          reference: "",
          stores:
            f.elements.audience.value === "all"
              ? "all"
              : f.elements.stores.value.split(",").map((v) => Number(v.trim())),
        });
        d.close();
        note("Seller notice published");
      } catch (err) {
        d.querySelector("[role=status]").textContent = err.message;
      }
    };
  }
  async function mfa() {
    const d = dialog(
      self.mfa_enabled ? "Disable staff MFA" : "Enable staff MFA",
      '<form class="modal-form"><label>Current password<input name="password" type="password" autocomplete="current-password" required></label>' +
        (self.mfa_enabled
          ? '<label>Authenticator or recovery code<input name="code" required autocomplete="one-time-code"></label>'
          : "") +
        '<p role="status" class="full-width ui-note"></p><button class="ui-button" type="submit">' +
        (self.mfa_enabled ? "Disable MFA" : "Get authenticator secret") +
        "</button></form>",
    );
    d.querySelector("form").onsubmit = async (e) => {
      e.preventDefault();
      try {
        const password = e.target.elements.password.value;
        if (self.mfa_enabled) {
          await api("/api/team/mfa", {
            action: "disable",
            password,
            code: e.target.elements.code.value,
          });
          location.assign("/admin-login.html");
          return;
        }
        const r = await api("/api/team/mfa", { action: "setup", password });
        d.querySelector(".dialog-body").innerHTML =
          "<p>Add this secret to your authenticator. Keep it private.</p><code>" +
          E(r.secret) +
          '</code><form class="modal-form"><label>Authenticator code<input name="code" required autocomplete="one-time-code"></label><p role="status" class="ui-note full-width"></p><button class="ui-button" type="submit">Enable MFA</button></form>';
        d.querySelector("form").onsubmit = async (ev) => {
          ev.preventDefault();
          try {
            const result = await api("/api/team/mfa", {
              action: "enable",
              password,
              code: ev.target.elements.code.value,
            });
            d.querySelector(".dialog-body").innerHTML =
              "<p>Save these one-use recovery codes privately. All sessions have been revoked.</p><pre>" +
              E(result.recovery_codes.join("\n")) +
              '</pre><a class="ui-button" href="/admin-login.html">Sign in with MFA</a>';
          } catch (err) {
            d.querySelector("[role=status]").textContent = err.message;
          }
        };
      } catch (err) {
        d.querySelector("[role=status]").textContent = err.message;
      }
    };
  }
  async function show(next) {
    view = next;
    $("#team-profile .profile-hero")?.classList.toggle(
      "business-compact",
      self.owner || next !== "profile",
    );
    $("#team-content").onclick = null;
    try {
      if (next === "profile") profile();
      else if (next === "employees") await employees();
      else if (next === "orders") await BongoraOps.orders($("#team-content"));
      else if (next === "products") await products();
      else if (next === "sellers") await sellers();
      else if (next === "support") await support();
      else if (next === "finance") await finance();
      else if (next === "notices") await notices();
      else if (next === "audit") {
        const d = await api("/api/team/audit");
        $("#team-content").innerHTML = card(
          "Staff access history",
          d.events
            .map(
              (e) =>
                "<p><strong>" +
                E(e.action) +
                "</strong> · " +
                E(e.actor_name) +
                " → " +
                E(e.target_name) +
                "<br><small>" +
                E(e.created_at) +
                "</small></p>",
            )
            .join("") || "No staff changes yet",
        );
      }
      document
        .querySelectorAll("[data-team-view]")
        .forEach((b) =>
          b.classList.toggle("active", b.dataset.teamView === next),
        );
    } catch (e) {
      note(e);
    }
  }
  async function upload(kind) {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/png,image/jpeg,image/webp";
    const previous = self.media[kind] || "";
    input.onchange = async () => {
      const file = input.files[0];
      if (!file) return;
      try {
        if (file.size > 1000000) throw Error("Use an image under 1 MB");
        const raw = await new Promise((res, rej) => {
          const reader = new FileReader();
          reader.onload = () => res(String(reader.result).split(",")[1]);
          reader.onerror = rej;
          reader.readAsDataURL(file);
        });
        await api("/api/team/media", {
          kind,
          expected_image: previous,
          image_base64: raw,
        });
        await loadSelf();
        await show(view);
        note("Profile image saved");
      } catch (e) {
        note(e);
      }
    };
    input.click();
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-change-password]")) password();
    const uploadButton = e.target.closest("[data-team-photo]");
    if (uploadButton) upload(uploadButton.dataset.teamPhoto);
  });
  if ($("#store-request-list")) {
    requests().catch(note);
    return;
  }
  $("#team-signout").onclick = async () => {
    try {
      await api("/api/signout", {});
      location.assign("/admin-login.html");
    } catch (e) {
      note(e);
    }
  };
  (async () => {
    try {
      if (!(await loadSelf())) return;
      const tabs = [
        ["profile", "My profile", true],
        ["employees", "Employees", self.owner],
        ["orders", "Orders", can("orders_read")],
        ["products", "Products", can("products_read")],
        ["sellers", "Seller applications", can("sellers_read")],
        ["support", "Support", can("support")],
        ["finance", "Finance", can("finance_read")],
        ["notices", "Seller notices", can("notices")],
        ["audit", "Access history", self.owner],
      ];
      $("#team-tabs").innerHTML = tabs
        .filter((t) => t[2])
        .map(
          (t) =>
            '<button class="ui-secondary" data-team-view="' +
            t[0] +
            '">' +
            t[1] +
            "</button>",
        )
        .join("");
      $("#team-tabs").onclick = (e) => {
        const b = e.target.closest("[data-team-view]");
        if (b) show(b.dataset.teamView);
      };
      await show(self.owner ? "employees" : "profile");
    } catch (e) {
      note(e);
      $("#team-content").innerHTML =
        blank(
          "Use an administrator or employee account to access staff tools.",
        ) +
        '<a class="ui-button" href="/admin-login.html">Admin & employee sign in</a>';
    }
  })();
})();
