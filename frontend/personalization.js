"use strict";
// First-party opt-in only. Anonymous visitors are never tracked by this script.
async function api(path, method = "GET", body) {
  const r = await fetch(path, {
    method,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!r.ok) throw Error("Request failed");
  return r.json();
}
let opted = false;
window.bongoraInterest = async (kind, data) => {
  if (!opted) return;
  try {
    await api("/api/personalization/event", "POST", { kind, ...data });
  } catch {}
};
(async () => {
  try {
    const m = await (window.bongoraMe ? window.bongoraMe() : api("/api/me"));
    if (m.user?.role !== "customer") return;
    const p = await api("/api/personalization");
    opted = p.enabled;
    const bar = document.createElement("div");
    bar.className = "privacy-bar";
    bar.innerHTML =
      '<span>🎯 Personalized recommendations: <strong id="pstatus"></strong></span> <button id="ptoggle"></button> <button id="pclear">Clear history</button>';
    bar.style.cssText =
      "padding:12px 18px;background:#e6f6f0;display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:center;font-size:13px";
    bar
      .querySelectorAll("button")
      .forEach(
        (b) =>
          (b.style.cssText =
            "border:1px solid #087e70;border-radius:8px;padding:7px 10px;background:white;color:#07594f;cursor:pointer"),
      );
    const target = document.querySelector("main");
    target.parentNode.insertBefore(bar, target);
    function refresh() {
      bar.querySelector("#pstatus").textContent = opted ? "ON" : "OFF";
      bar.querySelector("#ptoggle").textContent = opted
        ? "Turn off"
        : "Turn on";
    }
    refresh();
    bar.querySelector("#ptoggle").onclick = async () => {
      try {
        const r = await api("/api/personalization/enable", "POST", {
          enabled: !opted,
        });
        opted = r.enabled;
        refresh();
        location.reload();
      } catch {
        alert("Could not update preference");
      }
    };
    bar.querySelector("#pclear").onclick = async () => {
      if (!confirm("Delete your saved search and interest history?")) return;
      try {
        await api("/api/personalization/clear", "POST", {});
        location.reload();
      } catch {
        alert("Could not clear history");
      }
    };
  } catch {}
})();
