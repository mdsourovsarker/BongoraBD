"use strict";
document.getElementById("unsubscribe-confirm").onclick = async (e) => {
  e.target.disabled = true;
  try {
    const token = new URLSearchParams(location.search).get("token") || "",
      r = await fetch("/api/marketing/unsubscribe", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
        signal: AbortSignal.timeout(15000),
      }),
      d = await r.json();
    if (!r.ok) throw Error(d.error);
    document.getElementById("unsubscribe-status").textContent = d.message;
    history.replaceState(null, "", "/unsubscribe.html");
  } catch (err) {
    document.getElementById("unsubscribe-status").textContent = err.message;
    e.target.disabled = false;
  }
};
