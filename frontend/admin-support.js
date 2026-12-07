const $ = (id) => document.getElementById(id);
const td = (tr, v) => {
  let x = document.createElement("td");
  x.textContent = v ?? "—";
  tr.appendChild(x);
};
async function get(url) {
  const r = await fetch(url, { credentials: "same-origin", cache: "no-store" });
  const j = await r.json();
  if (!r.ok) throw Error(j.error || "Request failed");
  return j;
}
async function load() {
  try {
    $("status").textContent = "Loading...";
    let p = new URLSearchParams({ q: $("q").value, role: $("role").value });
    let [u, a] = await Promise.all([
      get("/api/admin/support/users?" + p),
      get("/api/admin/support/audit"),
    ]);
    $("users").replaceChildren();
    for (const x of u.users) {
      let tr = document.createElement("tr");
      [
        x.id,
        x.fullname,
        x.email,
        x.role,
        x.created_at,
        x.order_count,
        x.active_session_until
          ? new Date(x.active_session_until * 1000).toLocaleString()
          : "No active session",
      ].forEach((v) => td(tr, v));
      $("users").appendChild(tr);
    }
    $("audit").replaceChildren();
    for (const x of a.events) {
      let tr = document.createElement("tr");
      [x.created_at, x.event, x.actor, x.target_id].forEach((v) => td(tr, v));
      $("audit").appendChild(tr);
    }
    $("status").textContent = u.users.length + " accounts shown (maximum 100).";
  } catch (e) {
    $("status").textContent = e.message;
    $("users").replaceChildren();
    $("audit").replaceChildren();
  }
}
$("search").addEventListener("submit", (e) => {
  e.preventDefault();
  load();
});
load();
