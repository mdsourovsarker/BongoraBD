"use strict";
(() => {
  const E = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const T = (key, fallback) => window.BongoraI18n?.t(key) || fallback || key;
  const money = (n) =>
    new Intl.NumberFormat(document.documentElement.lang || "en", {
      style: "currency",
      currency: "BDT",
      currencyDisplay: "narrowSymbol",
    }).format((n || 0) / 100);
  async function api(url, data) {
    if (url === "/api/me" && !data && window.bongoraMe)
      return window.bongoraMe();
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
    if (!r.ok) throw Error(j.error || "Request failed");
    if (j.approval_required) {
      const e = Error("Approval #" + j.approval_required + ": " + j.message);
      e.approval_required = j.approval_required;
      throw e;
    }
    return j;
  }
  function dialog(title, body) {
    const d = document.createElement("dialog");
    d.className = "ui-dialog";
    d.innerHTML =
      '<div class="dialog-heading"><h2>' +
      E(title) +
      '</h2><button type="button" aria-label="Close">×</button></div><div class="dialog-body">' +
      body +
      "</div>";
    d.querySelector(".dialog-heading button").onclick = () => d.close();
    d.addEventListener("close", () => d.remove());
    d.addEventListener("click", (e) => {
      if (e.target === d) {
        const r = d.getBoundingClientRect();
        if (
          e.clientX < r.left ||
          e.clientX > r.right ||
          e.clientY < r.top ||
          e.clientY > r.bottom
        )
          d.close();
      }
    });
    document.body.append(d);
    d.showModal();
    return d;
  }
  async function confirmAction(title, fields, action) {
    const d = dialog(
      title,
      '<form class="modal-form">' +
        fields +
        '<p class="ui-note full-width" data-result></p><div class="inline-actions full-width"><button type="submit" class="ui-button">' +
        T("confirm", "Confirm") +
        '</button><button type="button" class="ui-secondary" data-cancel>' +
        T("cancel", "Cancel") +
        "</button></div></form>",
    );
    d.querySelector("[data-cancel]").onclick = () => d.close();
    d.querySelector("form").onsubmit = async (e) => {
      e.preventDefault();
      const b = e.target.querySelector("[type=submit]");
      b.disabled = true;
      try {
        await action(Object.fromEntries(new FormData(e.target)));
        d.close();
      } catch (err) {
        d.querySelector("[data-result]").textContent = err.message;
        if (err.approval_required) {
          const a = document.createElement("a");
          a.href = "/financial-approvals.html";
          a.target = "_blank";
          a.rel = "noopener";
          a.textContent = "Open financial approvals";
          d.querySelector("[data-result]").append(" ", a);
        }
        b.disabled = false;
      }
    };
    return d;
  }
  function inputDialog(title, fields) {
    return new Promise((resolve) => {
      let settled = false;
      const d = dialog(
        title,
        '<form class="modal-form">' +
          fields +
          '<div class="inline-actions full-width"><button class="ui-button" type="submit">' +
          T("confirm", "Confirm") +
          '</button><button class="ui-secondary" type="button" data-cancel>' +
          T("cancel", "Cancel") +
          "</button></div></form>",
      );
      const finish = (value) => {
        if (settled) return;
        settled = true;
        resolve(value);
      };
      d.querySelector("[data-cancel]").onclick = () => d.close();
      d.addEventListener("close", () => finish(null), { once: true });
      d.querySelector("form").onsubmit = (e) => {
        e.preventDefault();
        finish(Object.fromEntries(new FormData(e.target)));
        d.close();
      };
    });
  }
  const chip = (s) =>
    '<span class="status-chip ' + E(s) + '">' + E(T(s, s)) + "</span>";
  const metric = (label, value, hint = "") =>
    '<article class="metric"><span>' +
    E(label) +
    "</span><strong>" +
    E(value) +
    "</strong><small>" +
    E(hint) +
    "</small></article>";
  window.BongoraOps = {
    api,
    esc: E,
    money,
    dialog,
    confirmAction,
    inputDialog,
    chip,
    metric,
  };
})();
