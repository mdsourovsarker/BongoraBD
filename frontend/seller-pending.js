"use strict";
(() => {
  const el = document.getElementById("status");
  async function load() {
    const button = document.getElementById("refresh-status");
    button.disabled = true;
    try {
      const me = await fetch("/api/me", { cache: "no-store" }).then((r) =>
        r.json(),
      );
      if (!me.user || !["seller_pending", "seller"].includes(me.user.role)) {
        location.href = "/seller-signin.html";
        return;
      }
      if (me.user.role === "seller") {
        location.href = "/seller.html";
        return;
      }
      const r = await fetch("/api/seller-status", { cache: "no-store" });
      if (!r.ok)
        throw Error("Unable to load application status. Please retry.");
      const d = await r.json(),
        status = d.application?.status;
      el.textContent = status
        ? "Application status: " + status
        : "No application was found for this account.";
      document.getElementById("application-steps").innerHTML =
        status === "pending"
          ? '<span class="order-step done">Submitted</span><span class="order-step current" aria-current="step">Awaiting review</span><span class="order-step">Store activation</span>'
          : "";
    } catch (e) {
      el.textContent = e.message;
    } finally {
      button.disabled = false;
    }
  }
  document.getElementById("refresh-status").onclick = load;
  document.getElementById("signout").onclick = async () => {
    try {
      const r = await fetch("/api/signout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (!r.ok) throw Error("Could not sign out. Please retry.");
      location.href = "/seller-signin.html";
    } catch (e) {
      el.textContent = e.message;
    }
  };
  load();
})();
