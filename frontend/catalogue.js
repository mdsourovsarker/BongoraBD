"use strict";
(() => {
  let box = document.getElementById("catalogue");
  if (!box) return;
  const expand = () => {
    const d = box.querySelector(".catalogue-filters");
    if (d) d.open = innerWidth > 760;
  };
  expand();
  let controller,
    serial = 0;
  const originalTitle = document.title;
  const state = () => new URLSearchParams(location.hash.slice(1));
  async function load(q, push = true) {
    const ticket = ++serial;
    controller?.abort();
    controller = new AbortController();
    box.setAttribute("aria-busy", "true");
    let error = box.querySelector("[data-filter-error]");
    if (error) error.remove();
    try {
      const r = await fetch("/api/catalog?" + q, {
        signal: controller.signal,
        credentials: "omit",
        headers: { Accept: "application/json" },
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error || "Could not load products");
      if (ticket !== serial) return;
      const doc = new DOMParser().parseFromString(d.html, "text/html"),
        fresh = doc.getElementById("catalogue");
      box.replaceWith(fresh);
      box = fresh;
      expand();
      document.dispatchEvent(new CustomEvent("bongorabd:catalogue-updated"));
      if (push)
        history.pushState(
          {},
          "",
          location.pathname + location.search + "#" + q,
        );
      const message = box.querySelector(".catalogue-summary");
      message?.setAttribute("tabindex", "-1");
      message?.focus({ preventScroll: true });
    } catch (e) {
      if (e.name === "AbortError") return;
      error = document.createElement("p");
      error.dataset.filterError = "";
      error.setAttribute("role", "alert");
      error.textContent =
        e.message + ". Your previous results are still shown. Try again.";
      box.prepend(error);
    } finally {
      if (ticket === serial) box.removeAttribute("aria-busy");
    }
  }
  document.addEventListener("submit", (e) => {
    if (!e.target.matches("[data-server-catalog]")) return;
    e.preventDefault();
    const q = new URLSearchParams(new FormData(e.target));
    for (const [k, v] of [...q]) if (!v) q.delete(k);
    load(q);
  });
  document.addEventListener("click", (e) => {
    const a = e.target.closest(
      "#catalogue .catalogue-pager a,#catalogue .listing-tools a",
    );
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    load(new URL(a.href).searchParams);
  });
  window.addEventListener("popstate", () => {
    document.title = originalTitle;
    const q = state();
    if (!q.size) {
      const u = new URL(location.href);
      u.searchParams.forEach((v, k) => q.set(k, v));
    }
    load(q, false);
  });
  if (location.hash.length > 1) load(state(), false);
})();
