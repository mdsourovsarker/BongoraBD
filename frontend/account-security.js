"use strict";
(() => {
  const $ = (id) => document.getElementById(id),
    status = $("sessions-status");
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
    if (!r.ok) throw Error(j.error || "Request failed");
    return j;
  }
  async function sessions() {
    try {
      const j = await api("/api/account/sessions"),
        list = $("session-list");
      list.replaceChildren();
      for (const row of j.sessions) {
        const article = document.createElement("article"),
          label = document.createElement("p"),
          date = document.createElement("p"),
          button = document.createElement("button");
        label.textContent = (row.current ? "This device · " : "") + row.device;
        date.textContent =
          "Expires: " + new Date(row.expires_at * 1000).toLocaleString();
        button.type = "button";
        button.textContent = "Sign out this session";
        button.onclick = async () => {
          button.disabled = true;
          try {
            await api("/api/account/revoke-session", { id: row.id });
            if (row.current) {
              location.assign("/signin.html");
              return;
            }
            await sessions();
          } catch (e) {
            status.textContent = e.message;
            button.disabled = false;
          }
        };
        article.append(label, date, button);
        list.append(article);
      }
      status.textContent = j.sessions.length + " active sessions shown.";
    } catch (e) {
      status.textContent = e.message;
    }
  }
  $("refresh-sessions").onclick = sessions;
  $("revoke-all").onsubmit = async (e) => {
    e.preventDefault();
    const button = e.target.querySelector("button");
    button.disabled = true;
    try {
      await api("/api/account/revoke-all", {
        current_password: $("revoke-password").value,
      });
      $("revoke-password").value = "";
      location.assign("/signin.html");
    } catch (err) {
      status.textContent = err.message;
      button.disabled = false;
    }
  };
  $("f").onsubmit = async (e) => {
    e.preventDefault();
    const old = $("old").value,
      n = $("new").value,
      c = $("confirm").value,
      msg = $("msg"),
      button = e.target.querySelector("button");
    if (n !== c) {
      msg.textContent = "New passwords do not match";
      return;
    }
    button.disabled = true;
    try {
      const j = await api("/api/account/change-password", {
        current_password: old,
        new_password: n,
      });
      msg.textContent = j.message;
      e.target.reset();
      $("session-list").replaceChildren();
    } catch (err) {
      msg.textContent = err.message;
    } finally {
      button.disabled = false;
    }
  };
  api("/api/me")
    .then((j) => {
      if (!["admin", "employee", "seller_staff", "customer"].includes(j.user?.role)) return;
      $("mfa-controls").hidden = false;
      $("mfa-form").onsubmit = async (e) => {
        e.preventDefault();
        const data = Object.fromEntries(new FormData(e.target));
        const action = e.submitter.value;
        e.submitter.disabled = true;
        try {
          const r = await api(
            j.user.role === "customer"
              ? "/api/account/mfa"
              : j.user.role === "seller_staff"
              ? "/api/seller-staff/mfa"
              : j.user.role === "employee"
                ? "/api/team/mfa"
                : "/api/admin-mfa/" + action,
            { ...data, action },
          );
          $("mfa-result").textContent = r.secret
            ? "Private authenticator secret: " + r.secret
            : r.recovery_codes
              ? "Save recovery codes privately:\n" + r.recovery_codes.join("\n")
              : r.message || "Completed";
          if (action !== "setup") e.target.reset();
        } catch (err) {
          $("mfa-result").textContent = err.message;
        } finally {
          e.submitter.disabled = false;
        }
      };
    })
    .catch((e) => (status.textContent = e.message));
  sessions();
})();
