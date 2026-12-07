"use strict";
(() => {
  const $ = (id) => document.getElementById(id);
  let page = 1;
  const node = (tag, text) => {
    const n = document.createElement(tag);
    if (text !== undefined) n.textContent = text;
    return n;
  };
  async function api(url, data) {
    const r = await fetch(url, {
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
    if (!r.ok) throw Error(j.error);
    return j;
  }
  async function load() {
    try {
      const f = $("account-filter"),
        d = await api(
          "/api/admin/accounts?" +
            new URLSearchParams({
              page,
              q: f.elements.q.value,
              role: f.elements.role.value,
            }),
        );
      $("account-list").replaceChildren();
      $("account-status").textContent =
        d.total + " matching accounts · Page " + d.page + " of " + d.pages;
      for (const row of d.users) {
        const box = node("article"),
          title = node("h2", "#" + row.id + " · " + row.fullname),
          info = node("p", row.email + " · " + row.role),
          state = node("p", row.active ? "Active" : "Suspended"),
          form = document.createElement("form"),
          label = node("label", "Account active"),
          active = document.createElement("input"),
          reasonLabel = node("label", "Reason for this change"),
          reason = document.createElement("textarea"),
          save = node("button", "Save account state"),
          note = node("p", row.reason);
        box.className = "ui-card";
        active.type = "checkbox";
        active.checked = !!row.active;
        label.append(active);
        reason.required = true;
        reason.minLength = 10;
        reason.maxLength = 500;
        reasonLabel.append(reason);
        form.append(label, reasonLabel, save);
        form.onsubmit = async (e) => {
          e.preventDefault();
          save.disabled = true;
          try {
            const result = await api("/api/admin/accounts/state", {
              user_id: row.id,
              revision: row.revision,
              active: active.checked,
              reason: reason.value,
            });
            row.revision = result.revision;
            row.active = active.checked;
            state.textContent = row.active ? "Active" : "Suspended";
            note.textContent = reason.value;
            reason.value = "";
            $("account-status").textContent = result.message;
          } catch (err) {
            $("account-status").textContent = err.message;
          } finally {
            save.disabled = false;
          }
        };
        box.append(title, info, state, note, form);
        $("account-list").append(box);
      }
      $("accounts-previous").disabled = d.page <= 1;
      $("accounts-next").disabled = d.page >= d.pages;
    } catch (err) {
      $("account-status").textContent = err.message;
    }
  }
  $("account-filter").onsubmit = (e) => {
    e.preventDefault();
    page = 1;
    load();
  };
  $("accounts-previous").onclick = () => {
    page = Math.max(1, page - 1);
    load();
  };
  $("accounts-next").onclick = () => {
    page++;
    load();
  };
  load();
})();
