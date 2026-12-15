"use strict";
// Workspaces share a compact mobile drawer with keyboard and focus support.
(() => {
  const drawer = document.querySelector(".sidebar,.work-sidebar");
  if (!drawer) return;
  drawer.id = "work-navigation";
  const media = matchMedia("(max-width:950px)"),
    bar = document.createElement("div");
  bar.className = "mobile-workbar";
  bar.innerHTML =
    '<button type="button" aria-controls="work-navigation" aria-expanded="false">☰ <span>Menu</span></button><a href="/">BongoraBD</a>';
  document.body.prepend(bar);
  const toggle = bar.querySelector("button"),
    close = document.createElement("button");
  close.type = "button";
  close.className = "drawer-close";
  close.textContent = "Close menu ×";
  drawer.prepend(close);
  const shade = document.createElement("button");
  shade.type = "button";
  shade.className = "drawer-shade";
  shade.setAttribute("aria-label", "Close navigation");
  shade.hidden = true;
  document.body.append(shade);
  let last = null;
  function setOpen(open, restore = true) {
    document.body.classList.toggle("drawer-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    shade.hidden = !open;
    drawer.inert = media.matches && !open;
    if (open) {
      last = document.activeElement;
      close.focus();
    } else if (restore && last?.isConnected) {
      last.focus();
      last = null;
    }
  }
  toggle.onclick = () =>
    setOpen(toggle.getAttribute("aria-expanded") !== "true");
  close.onclick = shade.onclick = () => setOpen(false);
  drawer.addEventListener("click", (e) => {
    if (media.matches && e.target.closest("[data-view],nav a,#tabs button"))
      setOpen(false);
  });
  document.addEventListener("keydown", (e) => {
    if (!media.matches || !document.body.classList.contains("drawer-open"))
      return;
    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
    }
    if (e.key === "Tab") {
      const items = [
          ...drawer.querySelectorAll("button,a[href],input,select,summary"),
        ].filter((el) => !el.disabled && el.getBoundingClientRect().height > 0),
        first = items[0],
        last = items.at(-1);
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  });
  media.addEventListener("change", () => setOpen(false, false));
  setOpen(false, false);
})();
// Keep table fields discoverable as labelled records on small screens.
(() => {
  let queued = false;
  function annotate() {
    queued = false;
    document
      .querySelectorAll(
        ".op-table,.data-table,.utility-page table,.work-table table,#step2 table",
      )
      .forEach((table) => {
        const headers = [
          ...table.querySelectorAll("thead th,tr:first-child th"),
        ].map((th) => th.textContent.trim());
        if (!headers.length) return;
        table.classList.add("responsive-records");
        for (const tr of table.rows) {
          if (tr.cells[0]?.tagName === "TH") {
            tr.classList.add("record-header");
            continue;
          }
          [...tr.cells].forEach((cell, i) => {
            if (cell.colSpan === 1 && headers[i])
              cell.dataset.label = headers[i];
          });
        }
      });
  }
  function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(annotate);
  }
  new MutationObserver(schedule).observe(document.body, {
    childList: true,
    subtree: true,
  });
  schedule();
})();
