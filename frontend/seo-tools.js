"use strict";
(() => {
  const $ = (id) => document.getElementById(id),
    status = $("tool-status");
  let page = 1,
    categoryPage = 1,
    owner = false,
    timer,
    maxFeed = 1;
  const node = (tag, text) => {
    const n = document.createElement(tag);
    if (text !== undefined) n.textContent = text;
    return n;
  };
  async function api(path, data) {
    const r = await fetch("/api/workspace/tools/" + path, {
      credentials: "same-origin",
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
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
  }
  async function audits() {
    clearTimeout(timer);
    const d = await api("audits"),
      container = $("audit-results");
    container.replaceChildren();
    let active = false;
    for (const job of d.jobs) {
      const box = node("article"),
        heading = node("h3", "Audit #" + job.id + " · " + job.status),
        summary = node(
          "p",
          job.processed + " products checked. Last product ID: " + job.last_id,
        );
      box.append(heading, summary);
      for (const [key, value] of Object.entries(job.summary.counts || {}))
        box.append(node("p", key + ": " + value));
      if (job.summary.issues?.length) {
        const list = node("ul");
        for (const issue of job.summary.issues) {
          const item = node("li"),
            link = node("a", "#" + issue.product_id);
          link.href = "/product.html?id=" + issue.product_id;
          item.append(link, document.createTextNode(" · " + issue.code));
          list.append(item);
        }
        box.append(list);
      }
      if (job.summary.more_products) {
        const b = node(
          "button",
          "Continue from product " + job.summary.continue_after,
        );
        b.type = "button";
        b.onclick = () => {
          $("start-audit").elements.after_id.value = job.summary.continue_after;
          $("start-audit").requestSubmit();
        };
        box.append(b);
      }
      if (job.summary.issues_truncated)
        box.append(
          node(
            "p",
            "Issue detail list limited to 500; counts include all checked products.",
          ),
        );
      if (owner && ["queued", "running"].includes(job.status)) {
        const cancel = node("button", "Cancel / clear interrupted worker");
        cancel.type = "button";
        cancel.onclick = async () => {
          try {
            await api("audit-cancel", { job_id: job.id });
            await audits();
          } catch (e) {
            showError(e);
          }
        };
        box.append(cancel);
      }
      container.append(box);
      active ||= ["queued", "running"].includes(job.status);
    }
    if (active && !document.hidden)
      timer = setTimeout(() => audits().catch(showError), 1000);
  }
  function showError(e) {
    status.textContent = e.message;
  }
  async function content() {
    const d = await api("content?page=" + page),
      container = $("content-results");
    container.replaceChildren();
    for (const row of d.records) {
      const box = node("article");
      box.append(
        node("h3", "#" + row.id + " · " + row.title),
        node(
          "p",
          "Draft revision " +
            row.revision +
            " · " +
            (row.visible
              ? "Published revision " + row.published_revision
              : "Not published"),
        ),
      );
      if (row.visible) {
        const a = node("a", "View published article");
        a.href = "/journal/" + row.id + "/" + encodeURIComponent(row.slug);
        box.append(a);
      }
      if (owner)
        for (const action of ["publish", "unpublish"]) {
          const button = node(
            "button",
            action === "publish" ? "Approve & publish" : "Unpublish",
          );
          button.type = "button";
          button.disabled = action === "unpublish" && !row.visible;
          button.onclick = async () => {
            button.disabled = true;
            try {
              const r = await api(action, {
                record_id: row.id,
                revision: row.revision,
              });
              status.textContent = r.message;
              await content();
            } catch (e) {
              showError(e);
              button.disabled = false;
            }
          };
          box.append(button);
        }
      container.append(box);
    }
    if (!d.records.length)
      container.textContent = "No content drafts on this page.";
    $("content-previous").disabled = page === 1;
    $("content-next").disabled = d.records.length < 50;
  }
  async function categories() {
    const q = $("category-search").elements.q.value;
    const d = await api(
      "categories?" + new URLSearchParams({ page: categoryPage, q }),
    );
    const container = $("category-results");
    container.replaceChildren();
    for (const row of d.categories) {
      const details = document.createElement("details"),
        summary = node(
          "summary",
          row.name + " · " + (row.visible ? "Visible" : "Hidden"),
        ),
        form = document.createElement("form");
      function input(label, name, value, max) {
        const l = node("label", label),
          n = document.createElement("input");
        n.name = name;
        n.value = value;
        n.maxLength = max;
        l.append(n);
        form.append(l);
        return n;
      }
      const title = input("SEO title", "title", row.title, 70),
        description = input(
          "Meta description",
          "description",
          row.description,
          170,
        ),
        save = node("button", "Save category SEO");
      form.append(save);
      form.onsubmit = async (e) => {
        e.preventDefault();
        save.disabled = true;
        try {
          const r = await api("category-seo", {
            category_id: row.id,
            revision: row.revision,
            title: title.value,
            description: description.value,
          });
          row.revision = r.revision;
          status.textContent = r.message;
        } catch (e) {
          showError(e);
        } finally {
          save.disabled = false;
        }
      };
      details.append(summary, form);
      if (owner) {
        const historyButton = node("button", "Review category history");
        historyButton.type = "button";
        const history = document.createElement("div");
        historyButton.onclick = async () => {
          try {
            const r = await api("category-history?category_id=" + row.id);
            history.replaceChildren();
            for (const h of r.history) {
              const previous = JSON.parse(h.snapshot),
                button = node(
                  "button",
                  "Restore " +
                    h.created_at +
                    " · " +
                    (previous?.title || "Automatic defaults"),
                );
              button.type = "button";
              button.onclick = async () => {
                button.disabled = true;
                try {
                  const result = await api("category-rollback", {
                    category_id: row.id,
                    revision: row.revision,
                    history_id: h.id,
                  });
                  row.revision = result.revision;
                  title.value = previous?.title || "";
                  description.value = previous?.description || "";
                  status.textContent = result.message;
                  history.replaceChildren();
                } catch (e) {
                  showError(e);
                  button.disabled = false;
                }
              };
              history.append(button);
            }
            if (!r.history.length)
              history.textContent = "No previous metadata versions.";
          } catch (e) {
            showError(e);
          }
        };
        details.append(historyButton, history);
      }
      container.append(details);
    }
    $("category-previous").disabled = categoryPage === 1;
    $("category-next").disabled = d.categories.length < 50;
  }
  $("category-search").onsubmit = (e) => {
    e.preventDefault();
    categoryPage = 1;
    categories().catch(showError);
  };
  $("category-previous").onclick = () => {
    categoryPage = Math.max(1, categoryPage - 1);
    categories().catch(showError);
  };
  $("category-next").onclick = () => {
    categoryPage++;
    categories().catch(showError);
  };
  $("start-audit").onsubmit = async (e) => {
    e.preventDefault();
    const b = e.target.querySelector("button");
    b.disabled = true;
    try {
      await api("audit-start", {
        after_id: Number(e.target.elements.after_id.value),
      });
      await audits();
    } catch (e) {
      showError(e);
    } finally {
      b.disabled = false;
    }
  };
  $("refresh-audits").onclick = () => audits().catch(showError);
  $("content-previous").onclick = () => {
    page = Math.max(1, page - 1);
    content().catch(showError);
  };
  $("content-next").onclick = () => {
    page++;
    content().catch(showError);
  };
  $("feed-page").oninput = () => {
    const n = Number($("feed-page").value);
    $("feed-link").hidden = !Number.isInteger(n) || n < 1 || n > maxFeed;
    if (!$("feed-link").hidden)
      $("feed-link").href = "/merchant-feed.xml?page=" + n;
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) clearTimeout(timer);
    else audits().catch(showError);
  });
  (async () => {
    const me = await fetch("/api/me", { cache: "no-store" }).then((r) =>
      r.json(),
    );
    owner = me.user?.role === "admin";
    const feed = await api("feed");
    maxFeed = feed.feed_pages;
    $("feed-page").max = maxFeed;
    $("feed-description").textContent =
      feed.approved_products +
      " approved products · " +
      maxFeed +
      " feed pages · " +
      feed.instructions;
    await content();
    await categories();
    await audits();
    status.textContent =
      "Local tools ready. External integrations remain Not Connected.";
  })().catch(showError);
})();

(() => {
  const out = document.getElementById("technical-results"),
    status = document.getElementById("tool-status");
  if (!out) return;
  const node = (tag, text) => {
    const n = document.createElement(tag);
    n.textContent = text;
    return n;
  };
  async function api(action, data) {
    const r = await fetch("/api/workspace/technical/" + action, {
      credentials: "same-origin",
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
      ...(data
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(data),
          }
        : {}),
    });
    const d = await r.json();
    if (!r.ok) throw Error(d.error);
    return d;
  }
  async function load() {
    try {
      const d = await api("jobs");
      out.replaceChildren();
      for (const row of d.jobs) {
        const section = node("article", "");
        section.className = "ui-card";
        section.append(
          node("h3", "Technical audit #" + row.id + " · " + row.status),
          node(
            "p",
            (row.report.checked_pages || 0) +
              " pages · " +
              (row.report.issue_count || 0) +
              " findings",
          ),
        );
        for (const issue of row.report.issues || [])
          section.append(node("p", issue.path + " · " + issue.code));
        if (d.owner && ["queued", "running"].includes(row.status)) {
          const b = node("button", "Cancel technical audit");
          b.type = "button";
          b.onclick = async () => {
            try {
              await api("cancel", { job_id: row.id });
              await load();
            } catch (e) {
              status.textContent = e.message;
            }
          };
          section.append(b);
        }
        out.append(section);
      }
    } catch (e) {
      status.textContent = e.message;
    }
  }
  document.getElementById("start-technical").onclick = async (e) => {
    e.target.disabled = true;
    try {
      const r = await api("start", {});
      status.textContent = r.message;
      await load();
    } catch (err) {
      status.textContent = err.message;
    } finally {
      e.target.disabled = false;
    }
  };
  document.getElementById("refresh-technical").onclick = load;
  load();
})();
