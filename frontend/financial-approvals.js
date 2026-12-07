"use strict";
(() => {
  const $ = (id) => document.getElementById(id),
    node = (tag, text) => {
      const n = document.createElement(tag);
      n.textContent = text;
      return n;
    };
  let page = 1,
    revision = 0;
  const money = (n) => (n / 100).toFixed(2);
  function paisa(value) {
    if (!/^\d{1,10}(\.\d{1,2})?$/.test(value))
      throw Error("Use an amount with up to two decimal places");
    const [whole, fraction = ""] = value.split(".");
    return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  }
  async function api(path, data, full = false) {
    const r = await fetch(full ? path : "/api/financial-approvals/" + path, {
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
    const d = await api(
      "requests?" +
        new URLSearchParams({
          page,
          status: $("approval-filter").elements.status.value,
        }),
    );
    $("approval-list").replaceChildren();
    for (const row of d.requests) {
      const box = node("article", "");
      box.className = "ui-card";
      box.append(
        node(
          "h2",
          "#" + row.id + " · " + row.kind + " · BDT " + money(row.amount_paisa),
        ),
        node(
          "p",
          "Target #" +
            row.target_id +
            " · Requester #" +
            row.initiator_id +
            " · " +
            row.status,
        ),
        node("p", row.reason),
      );
      if (
        row.status === "pending" &&
        d.can_review &&
        row.initiator_id !== d.user_id
      ) {
        const f = document.createElement("form"),
          label = node("label", "Review reason"),
          reason = document.createElement("textarea");
        reason.required = true;
        reason.minLength = 10;
        reason.maxLength = 500;
        label.append(reason);
        f.append(label);
        for (const status of ["approved", "rejected"]) {
          const b = node(
            "button",
            status === "approved" ? "Approve operation" : "Reject operation",
          );
          b.type = "submit";
          b.onclick = () => (f.dataset.next = status);
          f.append(b);
        }
        f.onsubmit = async (e) => {
          e.preventDefault();
          try {
            const result = await api("review", {
              approval_id: row.id,
              revision: row.revision,
              status: f.dataset.next,
              reason: reason.value,
            });
            $("approval-status").textContent = result.message;
            await load();
          } catch (err) {
            $("approval-status").textContent = err.message;
          }
        };
        box.append(f);
      }
      if (row.status === "approved" && row.initiator_id === d.user_id) {
        const b = node("button", "Execute approved operation");
        b.type = "button";
        b.onclick = async () => {
          b.disabled = true;
          try {
            const result = await api(row.payload.path, row.payload.data, true);
            $("approval-status").textContent = result.message;
            await load();
          } catch (err) {
            $("approval-status").textContent = err.message;
            b.disabled = false;
          }
        };
        box.append(b);
      }
      $("approval-list").append(box);
    }
    if (!d.requests.length)
      $("approval-list").textContent = "No matching approval requests.";
    $("approval-previous").disabled = d.page <= 1;
    $("approval-next").disabled = d.page >= d.pages;
  }
  async function policy() {
    const d = await api("policy"),
      f = $("approval-policy");
    revision = d.revision;
    if (!d.owner)
      document.querySelector('a[href="/finance.html"]').href = "/team.html";
    f.elements.refund.value = money(d.refund_threshold_paisa);
    f.elements.payout.value = money(d.payout_threshold_paisa);
    for (const n of f.elements) n.disabled = !d.owner;
  }
  async function run() {
    try {
      await policy();
      await load();
    } catch (e) {
      $("approval-status").textContent = e.message;
    }
  }
  $("approval-policy").onsubmit = async (e) => {
    e.preventDefault();
    try {
      const d = await api("policy", {
        revision,
        refund_threshold_paisa: paisa(e.target.elements.refund.value),
        payout_threshold_paisa: paisa(e.target.elements.payout.value),
      });
      revision = d.revision;
      $("approval-status").textContent = "Approval thresholds saved.";
    } catch (err) {
      $("approval-status").textContent = err.message;
    }
  };
  $("approval-filter").onsubmit = (e) => {
    e.preventDefault();
    page = 1;
    run();
  };
  $("approval-previous").onclick = () => {
    page = Math.max(1, page - 1);
    run();
  };
  $("approval-next").onclick = () => {
    page++;
    run();
  };
  run();
})();
