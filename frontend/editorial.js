"use strict";
(() => {
  const $ = (id) => document.getElementById(id),
    node = (tag, text) => {
      const n = document.createElement(tag);
      n.textContent = text;
      return n;
    };
  let page = 1;
  const report = (e) => ($("tool-status").textContent = e.message || e);
  async function api(action, data) {
    const r = await fetch("/api/workspace/editorial/" + action, {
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
  async function ideas() {
    try {
      const d = await api("ideas");
      $("keyword-results").replaceChildren(
        node("p", d.scope),
        node("p", d.products_examined + " catalogue products examined"),
      );
      for (const row of d.ideas) {
        const p = node(
            "p",
            row.term + " · " + row.catalogue_products + " catalogue products",
          ),
          b = node("button", "Add to keyword workspace");
        b.type = "button";
        b.onclick = async () => {
          b.disabled = true;
          try {
            const r = await fetch("/api/workspace/save", {
              method: "POST",
              credentials: "same-origin",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                kind: "keyword",
                title: row.term,
                details:
                  "Source: current approved BongoraBD catalogue. " +
                  row.catalogue_products +
                  " matching catalogue products. Not search volume or ranking data.",
                status: "planned",
                url: "",
              }),
            });
            const result = await r.json();
            if (!r.ok) throw Error(result.error);
            report("Keyword idea saved");
          } catch (e) {
            report(e);
            b.disabled = false;
          }
        };
        p.append(" ", b);
        $("keyword-results").append(p);
      }
      for (const group of d.potential_duplicate_descriptions)
        $("keyword-results").append(
          node(
            "p",
            "Potential duplicate wording: " +
              group.products.map((p) => "#" + p.id + " " + p.name).join(" · "),
          ),
        );
    } catch (e) {
      report(e);
    }
  }
  async function links() {
    const d = await api("links?page=" + page);
    $("internal-link-list").replaceChildren();
    for (const row of d.links) {
      const box = node("article", "");
      box.className = "ui-card";
      box.append(
        node("h3", row.label),
        node(
          "p",
          "Article #" +
            row.article_id +
            " · " +
            row.article_title +
            " → Product #" +
            row.product_id +
            " · " +
            row.product_name,
        ),
        node("p", row.status + " · " + row.reason),
      );
      if (d.owner && ["pending", "approved"].includes(row.status)) {
        const f = document.createElement("form"),
          label = node("label", "Review reason"),
          reason = document.createElement("textarea");
        reason.required = true;
        reason.minLength = 10;
        reason.maxLength = 500;
        label.append(reason);
        f.append(label);
        for (const state of row.status === "pending"
          ? ["approved", "rejected"]
          : ["withdrawn"]) {
          const b = node(
            "button",
            state === "approved"
              ? "Approve internal link"
              : state === "rejected"
                ? "Reject internal link"
                : "Withdraw internal link",
          );
          b.type = "submit";
          b.onclick = () => (f.dataset.next = state);
          f.append(b);
        }
        f.onsubmit = async (e) => {
          e.preventDefault();
          try {
            report(
              (
                await api("review", {
                  link_id: row.id,
                  revision: row.revision,
                  status: f.dataset.next,
                  reason: reason.value,
                })
              ).message,
            );
            await links();
          } catch (err) {
            report(err);
          }
        };
        box.append(f);
      }
      $("internal-link-list").append(box);
    }
    $("link-previous").disabled = d.page <= 1;
    $("link-next").disabled = d.page >= d.pages;
  }
  $("load-keywords").onclick = ideas;
  $("internal-link-form").onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    try {
      const d = await api("propose", {
        article_id: Number(f.elements.article_id.value),
        product_id: Number(f.elements.product_id.value),
        label: f.elements.label.value,
      });
      report(d.message);
      f.reset();
      await links();
    } catch (err) {
      report(err);
    }
  };
  $("link-previous").onclick = () => {
    page = Math.max(1, page - 1);
    links().catch(report);
  };
  $("link-next").onclick = () => {
    page++;
    links().catch(report);
  };
  links().catch(report);
})();
