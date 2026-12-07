"use strict";
(() => {
  const $ = (id) => document.getElementById(id),
    status = $("recovery-status");
  let page = 1;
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
  for (const [id, url] of [
    ["request-reset", "/api/account/reset-request"],
    ["complete-reset", "/api/account/reset"],
  ])
    $(id).onsubmit = async (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(e.target)),
        button = e.target.querySelector("button");
      if (id === "complete-reset" && data.new_password !== data.confirm) {
        status.textContent = "Passwords do not match";
        return;
      }
      delete data.confirm;
      button.disabled = true;
      try {
        const r = await api(url, data);
        status.textContent = r.message;
        e.target.reset();
      } catch (err) {
        status.textContent = err.message;
      } finally {
        button.disabled = false;
      }
    };
  async function requests() {
    try {
      const data = await api("/api/account/recovery-requests?page=" + page),
        list = $("recovery-requests");
      list.replaceChildren();
      $("recovery-page").textContent = "Page " + page;
      $("previous-requests").disabled = page === 1;
      $("next-requests").disabled = data.requests.length < 50;
      for (const row of data.requests) {
        const article = document.createElement("article"),
          label = document.createElement("p"),
          form = document.createElement("form"),
          input = document.createElement("input"),
          check = document.createElement("input"),
          verified = document.createElement("label"),
          button = document.createElement("button");
        label.textContent = row.fullname + " · " + row.email + " · " + row.role;
        input.type = "password";
        input.placeholder = "Current administrator password";
        input.setAttribute("aria-label", "Current administrator password");
        input.autocomplete = "current-password";
        input.required = true;
        input.maxLength = 128;
        check.type = "checkbox";
        check.required = true;
        verified.append(
          check,
          document.createTextNode(" I verified account ownership"),
        );
        button.textContent = "Issue one-time token";
        form.append(input, verified, button);
        form.onsubmit = async (e) => {
          e.preventDefault();
          button.disabled = true;
          try {
            const r = await api("/api/account/reset-issue", {
              request_id: row.id,
              current_password: input.value,
              identity_verified: check.checked,
            });
            input.value = "";
            $("issued-token").textContent =
              "Private one-time token: " + r.token + " · " + r.message;
            await requests();
          } catch (err) {
            status.textContent = err.message;
            button.disabled = false;
          }
        };
        article.append(label, form);
        list.append(article);
      }
      if (!data.requests.length) list.textContent = "No pending requests.";
    } catch (err) {
      status.textContent = err.message;
    }
  }
  $("refresh-requests").onclick = requests;
  $("previous-requests").onclick = () => {
    if (page > 1) {
      page--;
      requests();
    }
  };
  $("next-requests").onclick = () => {
    page++;
    requests();
  };
  api("/api/me")
    .then((j) => {
      if (j.user?.role === "admin") {
        $("owner-recovery").hidden = false;
        requests();
      }
    })
    .catch(() => {});
})();
