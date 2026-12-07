"use strict";
(() => {
  const side = document.querySelector(".work-sidebar");
  if (!side) return;
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = "Metadata templates";
  side.append(b);
  window
    .bongoraMe?.()
    .then((d) => {
      b.hidden =
        d.user?.role !== "admin" && !d.staff?.permissions?.includes("seo");
    })
    .catch(() => (b.hidden = true));
  const content =
    document.querySelector(".work-main") ||
    document.querySelector(".work-shell>main") ||
    document.querySelector(".work-shell>div");
  if (!content) return;
  b.onclick = async () => {
    document
      .querySelector(".mobile-workbar button[aria-expanded=true]")
      ?.click();
    try {
      const r = await fetch("/api/discovery/config", { cache: "no-store" }),
        d = await r.json();
      if (!r.ok) throw Error(d.error);
      let section = document.getElementById("seo-templates");
      if (!section) {
        section = document.createElement("section");
        section.id = "seo-templates";
        section.className = "work-card seo-fields";
        content.prepend(section);
      }
      section.innerHTML =
        '<h2>Automatic product metadata</h2><p>Variables: {name}, {category}, {brand}, {price}, {seller}. Individual Product SEO overrides take priority. Use clear descriptions; do not repeat keywords.</p><form><label>Title formula<input name="title" maxlength="200" required></label><label>Description formula<textarea name="description" maxlength="400" required></textarea></label><button type="submit">Save templates</button><p role="status"></p></form>';
      const f = section.querySelector("form");
      f.elements.title.value = d.title;
      f.elements.description.value = d.description;
      f.onsubmit = async (e) => {
        e.preventDefault();
        const button = f.querySelector("button");
        button.disabled = true;
        try {
          const response = await fetch("/api/discovery/config", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(Object.fromEntries(new FormData(f))),
            }),
            data = await response.json();
          if (!response.ok) throw Error(data.error);
          f.querySelector("[role=status]").textContent =
            "Saved. Public product metadata uses this template unless individually overridden.";
        } catch (error) {
          f.querySelector("[role=status]").textContent = error.message;
        } finally {
          button.disabled = false;
        }
      };
      section.scrollIntoView({ behavior: "smooth" });
    } catch (e) {
      if (window.BongoraUI?.notice) BongoraUI.notice(e.message);
      else {
        b.textContent = e.message;
        setTimeout(() => (b.textContent = "Metadata templates"), 3500);
      }
    }
  };
})();
