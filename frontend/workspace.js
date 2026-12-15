"use strict";
(() => {
  const view = document.querySelector("#view"),
    status = document.querySelector("#status"),
    tabs = document.querySelector("#tabs");
  let role = "",
    kind = "",
    editing = null;
  const el = (tag, content, cls) => {
    const n = document.createElement(tag);
    if (content !== undefined) n.textContent = content;
    if (cls) n.className = cls;
    return n;
  };
  async function api(path, data) {
    const r = await fetch("/api/workspace/" + path, {
      method: data ? "POST" : "GET",
      credentials: "same-origin",
      headers: data ? { "Content-Type": "application/json" } : {},
      body: data ? JSON.stringify(data) : undefined,
      signal: AbortSignal.timeout(15000),
    });
    const j = await r.json();
    if (!r.ok) throw Error(j.error || "Request failed");
    return j;
  }
  function run(fn) {
    return async () => {
      status.textContent = "Loading…";
      try {
        await fn();
        status.textContent = "";
      } catch (e) {
        status.textContent = e.message;
      }
    };
  }
  function card(title) {
    const c = el("section", undefined, "work-card");
    c.append(el("h2", title));
    view.append(c);
    return c;
  }
  function field(form, label, name, type = "input", value = "") {
    const l = el("label", label),
      n = el(type);
    n.name = name;
    n.value = value;
    l.append(n);
    form.append(l);
    return n;
  }
  function button(parent, label, fn) {
    const b = el("button", label);
    b.type = "button";
    b.onclick = run(async () => {
      if (parent === tabs) {
        tabs
          .querySelectorAll("button")
          .forEach((x) => x.classList.toggle("active", x === b));
      }
      await fn();
    });
    parent.append(b);
    return b;
  }
  function table(parent, headers, rows) {
    const wrap = el("div", undefined, "work-table"),
      t = el("table"),
      head = el("tr");
    t.setAttribute("role", "table");
    head.setAttribute("role", "row");
    headers.forEach((h) => {
      const th = el("th", h);
      th.setAttribute("role", "columnheader");
      head.append(th);
    });
    t.append(head);
    for (const values of rows) {
      const row = el("tr");
      row.setAttribute("role", "row");
      for (const v of values) {
        const cell = el("td");
        cell.setAttribute("role", "cell");
        v instanceof Node
          ? cell.append(v)
          : (cell.textContent = String(v ?? ""));
        row.append(cell);
      }
      t.append(row);
    }
    wrap.append(t);
    parent.append(wrap);
  }
  async function overview() {
    view.replaceChildren();
    const d = await api("overview");
    const heading = el("div", undefined, "workspace-page-heading");
    const copy = el("div");
    copy.append(
      el("p", "BONGORABD / GROWTH WORKSPACE", "eyebrow"),
      el("h1", "SEO & Marketing"),
      el("p", "Plan your next move. Keep your catalog ready to be discovered."),
    );
    const tools = el("div", undefined, "workspace-tools");
    const a = el("a", "View marketplace", "ui-secondary");
    a.href = "/";
    tools.append(a);
    heading.append(copy, tools);
    view.append(heading);
    const c = card("Catalog health");
    c.append(el("p", "Product content checks from your current marketplace."));
    const stats = el("div", undefined, "work-stat");
    for (const [label, value] of [
      ["Approved products", d.catalog.n],
      ["Missing main images", d.catalog.missing_images || 0],
      ["Descriptions to improve", d.catalog.short_descriptions || 0],
    ]) {
      const n = el("div", label);
      n.append(el("strong", value));
      stats.append(n);
    }
    c.append(stats);
    const quick = card("Your growth toolkit");
    const grid = el("div", undefined, "profile-quicklinks");
    for (const [title, kind] of [
      ["Keyword research", "keyword"],
      ["Campaign planner", "campaign"],
      ["Team tasks", "task"],
      ["Content planning", "content"],
    ]) {
      if (
        (role === "marketing_manager" &&
          !["campaign", "task"].includes(kind)) ||
        (role === "seo_specialist" && kind === "campaign")
      )
        continue;
      button(grid, title, () => records(kind));
    }
    quick.append(grid);
    const dup = card("Potential duplicate listings");
    dup.append(
      el(
        "p",
        "Matching names need a review. They may be legitimate variants or different sellers; nothing is removed automatically.",
      ),
    );
    if (d.duplicates.length)
      table(
        dup,
        ["Product name", "Matches"],
        d.duplicates.map((x) => [x.name, x.count]),
      );
    else dup.append(el("p", "No exact duplicate names found."));
    const connections = card("Reporting connections");
    connections.append(
      el(
        "p",
        "Live search, traffic and advertising reports are unavailable until their provider adapters and account connections are configured.",
      ),
    );
    const providers = el("div", undefined, "integration-grid");
    for (const item of d.integrations) {
      const tile = el("article", undefined, "integration-item");
      tile.append(
        el("strong", item.name),
        el("span", "Not Connected", "status-chip"),
        el("p", "No live data is being imported."),
      );
      providers.append(tile);
    }
    connections.append(providers);
    if (d.role === "admin") {
      const rev = card("Recorded merchandise collections");
      rev.append(
        el("strong", "৳" + (d.collected_less_refunds_paisa / 100).toFixed(2)),
        el(
          "p",
          "Confirmed COD collections less posted refunds. Uncollected orders and shipping are excluded. Campaign attribution is not connected.",
        ),
      );
    }
  }
  async function records(k) {
    kind = k;
    editing = null;
    view.replaceChildren();
    const c = card(k.replace("_", " ") + " workspace");
    c.append(
      el(
        "p",
        k === "ranking"
          ? "Manual observations only. Record the source, date, query, country, device and observed position in notes. No live ranking or keyword-volume provider is connected."
          : "Use notes for source evidence, targets, dates and approvals. Records are planning data; publishing, ad spend and email sending are not automated.",
      ),
    );
    const form = el("form");
    const title = field(form, "Title", "title");
    title.required = true;
    title.maxLength = 160;
    const details = field(form, "Notes / evidence", "details", "textarea");
    details.maxLength = 4000;
    details.rows = 4;
    const url = field(form, "Reference or landing-page URL", "url");
    url.type = "url";
    const state = field(form, "Status", "status", "select");
    ["planned", "active", "paused", "done", "archived"].forEach((v) => {
      const o = el("option", v);
      o.value = v;
      state.append(o);
    });
    const submit = el("button", "Save record");
    submit.type = "submit";
    form.append(submit);
    form.onsubmit = (e) => {
      e.preventDefault();
      run(async () => {
        await api("save", {
          kind: k,
          ...Object.fromEntries(new FormData(form)),
          ...(editing ? { id: editing.id, revision: editing.revision } : {}),
        });
        await records(k);
      })();
    };
    c.append(form);
    const list = card("Saved records");
    const { records: rows, next_before } = await api(
      "records?kind=" + encodeURIComponent(k),
    );
    const render = (rows) =>
      rows.map((r) => {
        const b = el("button", "Edit");
        b.onclick = () => {
          editing = r;
          title.value = r.title;
          details.value = r.details;
          url.value = r.url;
          state.value = r.status;
          title.focus();
        };
        return [r.id, r.title, r.status, r.details, b];
      });
    table(list, ["ID", "Title", "Status", "Notes", "Action"], render(rows));
    if (next_before)
      button(list, "Load older records", async () => {
        const d = await api(
          "records?kind=" + encodeURIComponent(k) + "&before=" + next_before,
        );
        table(
          list,
          ["ID", "Title", "Status", "Notes", "Action"],
          render(d.records),
        );
      });
  }
  async function products() {
    view.replaceChildren();
    const c = card("Product SEO Studio");
    c.append(
      el(
        "p",
        "Only approved products can be publicly served. Saving metadata never changes approval or stock. Titles: 70 characters; descriptions: 170 characters.",
      ),
    );
    const { products } = await api("products");
    for (const p of products) {
      const form = el("form");
      form.append(el("h3", "#" + p.id + " · " + p.name + " · " + p.status));
      const t = field(
        form,
        "SEO title",
        "title",
        "input",
        p.seo_title || p.name + " | BongoraBD",
      );
      t.required = true;
      t.maxLength = 70;
      const d = field(
        form,
        "Meta description",
        "description",
        "textarea",
        p.seo_description,
      );
      d.required = true;
      d.maxLength = 170;
      const b = el("button", "Save SEO metadata");
      b.type = "submit";
      form.append(b);
      form.onsubmit = (e) => {
        e.preventDefault();
        run(async () => {
          await api("product-seo", {
            product_id: p.id,
            ...Object.fromEntries(new FormData(form)),
          });
          status.textContent = "Saved";
        })();
      };
      c.append(form);
    }
  }
  async function translations() {
    view.replaceChildren();
    const c = card("Product languages");
    c.append(
      el(
        "p",
        "Translations are authored content. Missing translations fall back to the original product text; no automatic translation is claimed. Saved translations appear after a page reload in the selected language.",
      ),
    );
    const products = (await api("products")).products;
    const f = el("form");
    const pid = field(f, "Product", "product_id", "select");
    for (const p of products) {
      const o = el("option", "#" + p.id + " " + p.name);
      o.value = p.id;
      pid.append(o);
    }
    const language = field(f, "Language", "lang", "select");
    for (const [code, name] of [
      ["en", "English"],
      ["bn", "বাংলা"],
      ["hi", "हिन्दी"],
      ["ar", "العربية"],
    ]) {
      const o = el("option", name);
      o.value = code;
      language.append(o);
    }
    const name = field(f, "Translated product name", "name"),
      desc = field(f, "Translated description", "description", "textarea");
    name.required = desc.required = true;
    name.maxLength = 120;
    desc.maxLength = 4000;
    const save = el("button", "Save translation");
    save.type = "submit";
    f.append(save);
    const note = el("p");
    c.append(f, note);
    const load = async () => {
      const r = await fetch(
        "/api/experience/translations?product_id=" + pid.value,
        { credentials: "same-origin" },
      );
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      const row = d.translations.find((t) => t.lang === language.value);
      name.value = row?.name || "";
      desc.value = row?.description || "";
    };
    pid.onchange = language.onchange = run(load);
    f.onsubmit = (e) => {
      e.preventDefault();
      run(async () => {
        const r = await fetch("/api/experience/translation", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...Object.fromEntries(new FormData(f)),
            product_id: Number(pid.value),
          }),
        });
        const d = await r.json();
        if (!r.ok) throw Error(d.error);
        note.textContent =
          "Translation saved. Reload the product page to view it.";
      })();
    };
    if (products.length) await load();
  }
  async function history() {
    view.replaceChildren();
    const { history } = await api("history");
    table(
      card("Record change history"),
      ["Version", "Record", "Date", "Action"],
      history.map((r) => {
        const b = el("button", "Restore this version");
        b.onclick = run(async () => {
          await api("rollback", { history_id: r.id });
          await historyView();
        });
        return [r.id, r.record_id, r.created_at, b];
      }),
    );
  }
  const historyView = history;
  async function roles() {
    view.replaceChildren();
    const c = card("Team access");
    c.append(
      el(
        "p",
        "Grant workspace permissions to an existing account ID. These grants never provide customer, seller or financial administration rights.",
      ),
    );
    const f = el("form");
    const uid = field(f, "Existing account ID", "user_id");
    uid.type = "number";
    uid.min = "1";
    uid.required = true;
    const r = field(f, "Workspace role", "role", "select");
    for (const v of ["seo_specialist", "marketing_manager", "remove"]) {
      const o = el("option", v);
      o.value = v;
      r.append(o);
    }
    const b = el("button", "Save access");
    b.type = "submit";
    f.append(b);
    f.onsubmit = (e) => {
      e.preventDefault();
      run(async () => {
        await api("roles", { user_id: Number(uid.value), role: r.value });
        await roles();
      })();
    };
    c.append(f);
    const { members } = await api("roles");
    table(
      c,
      ["Account ID", "Name", "Role"],
      members.map((m) => [m.user_id, m.fullname, m.role]),
    );
  }
  async function marketingReport() {
    view.replaceChildren();
    const c = card("First-party campaign outcomes"),
      d = await api("marketing-report");
    c.append(
      el("p", d.scope),
      el(
        "p",
        "Newsletter opt-ins: " +
          d.newsletter_opt_ins +
          " · External email/advertising delivery: " +
          d.external_delivery,
      ),
    );
    table(
      c,
      [
        "Source",
        "Medium",
        "Campaign",
        "Attributed orders",
        "Posted merchandise collections less refunds",
      ],
      d.campaigns.map((r) => [
        r.source,
        r.medium,
        r.campaign,
        r.orders,
        "BDT " + (r.collected_less_refunds_paisa / 100).toFixed(2),
      ]),
    );
    table(
      c,
      ["First-party event", "Count"],
      d.events.map((r) => [r.event, r.count]),
    );
    if (!d.campaigns.length)
      c.append(
        el("p", "No consenting-customer campaign orders in this period."),
      );
  }
  function utm() {
    view.replaceChildren();
    const c = card("UTM campaign link builder"),
      f = el("form");
    const u = field(f, "Landing-page URL", "url");
    u.type = "url";
    u.required = true;
    for (const name of ["source", "medium", "campaign", "content"])
      field(f, "utm_" + name, name);
    const b = el("button", "Build URL");
    b.type = "submit";
    f.append(b);
    const out = el("p");
    f.onsubmit = (e) => {
      e.preventDefault();
      try {
        const data = Object.fromEntries(new FormData(f)),
          url = new URL(data.url);
        if (!["https:", "http:"].includes(url.protocol))
          throw Error("Use an HTTP(S) URL");
        for (const k of ["source", "medium", "campaign", "content"])
          if (data[k]) url.searchParams.set("utm_" + k, data[k]);
        out.textContent = url.href;
      } catch (e) {
        out.textContent = e.message;
      }
    };
    c.append(f, out);
  }
  run(async () => {
    const d = await api("overview");
    role = d.role;
    button(tabs, "Overview & integrations", overview);
    const kinds =
      role === "marketing_manager"
        ? ["campaign", "task"]
        : role === "seo_specialist"
          ? [
              "keyword",
              "task",
              "ranking",
              "outreach",
              "content",
              "internal_link",
            ]
          : [
              "keyword",
              "campaign",
              "task",
              "ranking",
              "outreach",
              "content",
              "internal_link",
            ];
    for (const k of kinds)
      button(
        tabs,
        {
          keyword: "Keyword research",
          campaign: "Campaign planner",
          task: "Team tasks",
          ranking: "Rank observations",
          outreach: "Outreach",
          content: "Content planner",
          internal_link: "Internal links",
        }[k],
        () => records(k),
      );
    if (role !== "marketing_manager") {
      button(tabs, "Product SEO", products);
      const tools = el("a", "SEO execution tools");
      tools.href = "/seo-tools.html";
      tabs.append(tools);
    }
    if (["admin", "marketing_manager", "seo_marketing"].includes(role)) {
      const campaigns = el("a", "Campaign studio");
      campaigns.href = "/campaigns.html";
      tabs.append(campaigns);
    }
    button(tabs, "UTM builder", utm);
    if (["admin", "marketing_manager", "seo_marketing"].includes(role))
      button(tabs, "Campaign outcomes", marketingReport);
    if (role === "admin") {
      button(tabs, "Product languages", translations);
      button(tabs, "Change history", historyView);
      button(tabs, "Team access", roles);
    }
    await overview();
  })();
})();
