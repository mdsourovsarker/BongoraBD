"use strict";
(() => {
  const originalFetch = window.fetch.bind(window);
  let pending;
  function confirmIdentity() {
    return new Promise((resolve) => {
      const d = document.createElement("dialog");
      d.className = "reauth-dialog";
      const form = document.createElement("form"),
        title = document.createElement("h2"),
        intro = document.createElement("p"),
        password = document.createElement("input"),
        otp = document.createElement("input"),
        submit = document.createElement("button"),
        cancel = document.createElement("button"),
        status = document.createElement("p");
      title.textContent = "Confirm your identity";
      intro.textContent =
        "This sensitive action requires a recent password check. If MFA is enabled, also enter a fresh authenticator or recovery code.";
      function field(text, input) {
        const label = document.createElement("label");
        label.textContent = text;
        label.append(input);
        form.append(label);
      }
      password.type = "password";
      password.autocomplete = "current-password";
      password.maxLength = 128;
      password.required = true;
      otp.autocomplete = "one-time-code";
      otp.maxLength = 64;
      submit.type = "submit";
      submit.textContent = "Confirm identity";
      cancel.type = "button";
      cancel.textContent = "Cancel";
      status.setAttribute("role", "status");
      form.append(title, intro);
      field("Current password", password);
      field("Authenticator / recovery code (if enabled)", otp);
      form.append(status, submit, cancel);
      d.append(form);
      let confirmed = false;
      d.addEventListener(
        "close",
        () => {
          password.value = "";
          otp.value = "";
          d.remove();
          resolve(confirmed);
        },
        { once: true },
      );
      cancel.onclick = () => d.close();
      form.onsubmit = async (e) => {
        e.preventDefault();
        submit.disabled = true;
        try {
          const response = await originalFetch("/api/account/reauth", {
            method: "POST",
            credentials: "same-origin",
            cache: "no-store",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ password: password.value, otp: otp.value }),
          });
          const result = await response.json();
          if (!response.ok) throw Error(result.error || "Confirmation failed");
          confirmed = true;
          d.close();
        } catch (err) {
          status.textContent = err.message;
          submit.disabled = false;
        }
      };
      document.body.append(d);
      d.showModal();
      password.focus();
    });
  }
  window.fetch = async function (input, options) {
    const method = String(
      options?.method || (input instanceof Request ? input.method : "GET"),
    ).toUpperCase();
    const url = new URL(
      input instanceof Request ? input.url : input,
      location.href,
    );
    const template = input instanceof Request ? input.clone() : input;
    const response = await originalFetch(input, options);
    if (
      (method !== "GET" && method !== "POST") ||
      url.origin !== location.origin ||
      !url.pathname.startsWith("/api/") ||
      url.pathname === "/api/account/reauth" ||
      response.status !== 428
    )
      return response;
    let result;
    try {
      result = await response.clone().json();
    } catch {
      return response;
    }
    if (!result.reauth_required) return response;
    if (!pending) pending = confirmIdentity().finally(() => (pending = null));
    if (!(await pending)) return response;
    return originalFetch(
      template instanceof Request ? template.clone() : template,
      options,
    );
  };
  const downloadPaths = new Set([
    "/api/invoice",
    "/api/pro/export",
    "/api/private-files/download",
    "/api/workspace/campaigns/download.eml",
    "/api/admin/backup",
    "/api/seller/inventory.csv",
    "/api/business/statement",
  ]);
  function showDownloadError(message) {
    const d = document.createElement("dialog");
    d.className = "reauth-dialog";
    const title = document.createElement("h2");
    title.textContent = "Download could not start";
    const detail = document.createElement("p");
    detail.setAttribute("role", "alert");
    detail.textContent = message;
    const close = document.createElement("button");
    close.type = "button";
    close.textContent = "Close";
    close.onclick = () => d.close();
    d.append(title, detail, close);
    d.addEventListener("close", () => d.remove(), { once: true });
    document.body.append(d);
    d.showModal();
    close.focus();
  }
  document.addEventListener("click", async (event) => {
    const target =
      event.target instanceof Element ? event.target : event.target.parentElement;
    const link = target?.closest("a[href]");
    if (
      !link ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    const url = new URL(link.href, location.href);
    if (
      url.origin !== location.origin ||
      !downloadPaths.has(url.pathname) ||
      (url.pathname === "/api/business/statement" &&
        url.searchParams.get("format") !== "pdf") ||
      (link.target && link.target !== "_self")
    )
      return;
    event.preventDefault();
    if (link.getAttribute("aria-busy") === "true") return;
    link.setAttribute("aria-busy", "true");
    try {
      const response = await window.fetch(url.href, {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!response.ok) {
        let message = "Download failed (" + response.status + ").";
        try {
          const result = await response.clone().json();
          if (result.error) message = result.error;
        } catch {}
        throw Error(message);
      }
      const blob = await response.blob();
      const disposition = response.headers.get("Content-Disposition") || "";
      const filename = disposition.match(/filename="([^"]+)"/i)?.[1];
      const download = document.createElement("a");
      download.href = URL.createObjectURL(blob);
      download.download = /^[\w.-]+$/.test(filename || "")
        ? filename
        : "download";
      download.hidden = true;
      document.body.append(download);
      download.click();
      download.remove();
      setTimeout(() => URL.revokeObjectURL(download.href), 1000);
    } catch (error) {
      showDownloadError(error.message || "Download failed.");
    } finally {
      link.removeAttribute("aria-busy");
    }
  });
})();
