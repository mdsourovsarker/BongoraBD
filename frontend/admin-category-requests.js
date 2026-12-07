"use strict";
const escapeText = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
async function refresh() {
  const r = await fetch("/api/admin/category-requests", {
    credentials: "same-origin",
  });
  const j = await r.json();
  if (!r.ok) {
    document.querySelector("#requests").textContent =
      j.error || "Unable to load";
    return;
  }
  document.querySelector("#requests").innerHTML = j.requests.length
    ? '<div class="table-wrap"><table><thead><tr><th>Seller</th><th>Subcategory</th><th>Main category</th><th>Status</th><th>Submitted</th><th>Action</th></tr></thead><tbody>' +
      j.requests
        .map(
          (x) =>
            `<tr><td>${escapeText(x.seller_name || "Unknown")}</td><td>${escapeText(x.name)}</td><td>${escapeText(x.parent_name)}</td><td>${escapeText(x.status)}</td><td>${escapeText(x.created_at)}</td><td>${x.status === "pending" ? `<button class="primary" data-id="${x.id}" data-decision="approve">Approve</button> <button class="secondary" data-id="${x.id}" data-decision="reject">Reject</button>` : "—"}</td></tr>`,
        )
        .join("") +
      "</tbody></table></div>"
    : "No subcategory requests yet.";
}
document.querySelector("#requests").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-decision]");
  if (!b) return;
  b.disabled = true;
  try {
    const r = await fetch("/api/admin/category-request-review", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: Number(b.dataset.id),
        decision: b.dataset.decision,
      }),
    });
    const j = await r.json();
    document.querySelector("#requestStatus").textContent =
      j.message || j.error || "Unknown result";
    await refresh();
  } catch (err) {
    document.querySelector("#requestStatus").textContent = err.message;
  } finally {
    b.disabled = false;
  }
});
refresh();
