"use strict";
(() => {
  const $ = (id) => document.getElementById(id),
    node = (tag, text) => {
      const n = document.createElement(tag);
      n.textContent = text;
      return n;
    };
  let page = 1,
    editing = null;
  const cursors = new Map();
  async function api(path, data) {
    const r = await fetch("/api/workspace/campaigns/" + path, {
      credentials: "same-origin",
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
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
  function report(e) {
    $("campaign-status").textContent = e.message || e;
  }
  function localDate(iso) {
    const d = new Date(iso);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
  }
  async function load() {
    const d = await api("list?page=" + page);
    $("campaign-list").replaceChildren();
    for (const row of d.campaigns) {
      const box = node("article", "");
      box.className = "ui-card";
      box.append(
        node("h2", row.title),
        node(
          "p",
          row.status +
            " · " +
            new Date(row.scheduled_at).toLocaleString() +
            " · " +
            row.queued_count +
            " local drafts",
        ),
        node("p", row.subject),
        node("p", row.body),
      );
      const edit = node("button", "Edit draft");
      edit.type = "button";
      edit.onclick = () => {
        editing = row;
        const f = $("campaign-form");
        for (const key of ["title", "subject", "body", "segment"])
          f.elements[key].value = row[key];
        f.elements.scheduled.value = localDate(row.scheduled_at);
        f.scrollIntoView({ behavior: "smooth" });
        f.elements.title.focus();
      };
      box.append(edit);
      if (d.owner && row.status === "draft") {
        const b = node("button", "Approve campaign");
        b.type = "button";
        b.onclick = async () => {
          b.disabled = true;
          try {
            report(
              (
                await api("approve", {
                  campaign_id: row.id,
                  revision: row.revision,
                })
              ).message,
            );
            await load();
          } catch (e) {
            report(e);
            b.disabled = false;
          }
        };
        box.append(b);
      }
      if (row.status === "approved") {
        const b = node("button", "Prepare up to 100 local drafts");
        b.type = "button";
        b.onclick = async () => {
          b.disabled = true;
          try {
            const result = await api("prepare", {
              campaign_id: row.id,
              after_user_id: cursors.get(row.id) || 0,
            });
            report(result.message);
            cursors.set(row.id, result.next_after_user || 0);
            if (result.next_after_user) {
              b.textContent = "Prepare next batch";
              b.disabled = false;
            }
            await load();
          } catch (e) {
            report(e);
            b.disabled = false;
          }
        };
        box.append(b);
      }
      const out = node("div", ""),
        view = node("button", "View local draft outbox");
      view.type = "button";
      let outpage = 1;
      async function drafts() {
        try {
          const r = await api(
            "outbox?" +
              new URLSearchParams({ campaign_id: row.id, page: outpage }),
          );
          out.replaceChildren();
          for (const item of r.outbox) {
            const p = node(
              "p",
              "#" +
                item.id +
                " · Customer #" +
                item.user_id +
                " · " +
                item.status,
            );
            if (item.status === "queued") {
              const a = node("a", "Download draft .eml");
              a.href = "/api/workspace/campaigns/download.eml?id=" + item.id;
              p.append(" · ", a);
            }
            out.append(p);
          }
          for (const [label, change, disabled] of [
            ["Previous drafts", -1, outpage <= 1],
            ["Next drafts", 1, outpage >= r.pages],
          ]) {
            const b = node("button", label);
            b.type = "button";
            b.disabled = disabled;
            b.onclick = () => {
              outpage += change;
              drafts();
            };
            out.append(b);
          }
        } catch (e) {
          report(e);
        }
      }
      view.onclick = drafts;
      box.append(view, out);
      $("campaign-list").append(box);
    }
    $("campaign-previous").disabled = d.page <= 1;
    $("campaign-next").disabled = d.page >= d.pages;
  }
  $("campaign-form").elements.scheduled.value = localDate(
    new Date().toISOString(),
  );
  $("campaign-form").onsubmit = async (e) => {
    e.preventDefault();
    const b = e.target.querySelector("button");
    b.disabled = true;
    try {
      const f = e.target,
        data = {
          ...Object.fromEntries(new FormData(f)),
          scheduled_at: new Date(f.elements.scheduled.value).toISOString(),
          ...(editing ? { id: editing.id, revision: editing.revision } : {}),
        };
      delete data.scheduled;
      report((await api("save", data)).message);
      editing = null;
      f.reset();
      await load();
    } catch (err) {
      report(err);
    } finally {
      b.disabled = false;
    }
  };
  $("campaign-form").onreset = () => {
    editing = null;
    setTimeout(
      () =>
        ($("campaign-form").elements.scheduled.value = localDate(
          new Date().toISOString(),
        )),
      0,
    );
  };
  $("campaign-previous").onclick = () => {
    page = Math.max(1, page - 1);
    load().catch(report);
  };
  $("campaign-next").onclick = () => {
    page++;
    load().catch(report);
  };
  load().catch(report);
})();
