"use strict";
(() => {
  const panel = document.querySelector("#step0");
  if (!panel) return;
  const section = document.createElement("section");
  section.className = "seo-fields";
  section.innerHTML =
    '<h2>Search appearance & image descriptions</h2><p>Use a factual brand and a clear URL. Describe each image for people using screen readers. Saving changes requires marketplace approval.</p><form id="seller-seo-form"><label>Brand (optional)<input name="brand" maxlength="80" placeholder="Use the actual brand; leave blank if unbranded"></label><label>URL slug<input name="slug" maxlength="100" placeholder="Generated from the product name"></label><p class="seo-url" data-seo-url></p><details><summary>Saved search metadata preview</summary><p data-saved-meta-title></p><p data-saved-meta-description></p><p>Search engines may choose different wording.</p></details><div data-image-alts></div><button type="submit">Save SEO details</button><p role="status" data-seo-status></p></form>';
  panel.append(section);
  const form = section.querySelector("form"),
    status = section.querySelector("[data-seo-status]");
  let current = 0;
  const esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  async function load() {
    const id = Number(new URLSearchParams(location.search).get("id"));
    if (!id) {
      section.hidden = true;
      return;
    }
    section.hidden = false;
    current = id;
    try {
      const [r, o] = await Promise.all([
        fetch("/api/discovery/product?id=" + id, { cache: "no-store" }),
        fetch("/api/seller/product-options?id=" + id, { cache: "no-store" }),
      ]);
      const d = await r.json(),
        gallery = await o.json();
      if (!r.ok) throw Error(d.error);
      section.querySelector("[data-saved-meta-title]").textContent =
        d.preview_title;
      section.querySelector("[data-saved-meta-description]").textContent =
        d.preview_description;
      form.elements.brand.value = d.brand;
      form.elements.slug.value = d.slug;
      section.querySelector("[data-seo-url]").textContent =
        "Product URL: " + d.url;
      section.querySelector("[data-image-alts]").innerHTML =
        d.alts
          .map((a) => {
            const image = gallery.images?.find((i) => i.id === a.image_id);
            return (
              '<label class="image-alt-row">' +
              (image
                ? '<img src="/uploads/' +
                  encodeURIComponent(image.image_name) +
                  '" alt="">'
                : "") +
              '<span>Image description<input data-image-alt="' +
              a.image_id +
              '" maxlength="180" minlength="3" value="' +
              esc(a.alt) +
              '" required placeholder="e.g. Blue cotton shirt, front view"></span></label>'
            );
          })
          .join("") || "<p>Add gallery photos, then describe them here.</p>";
    } catch (e) {
      status.textContent = e.message;
    }
  }
  form.onsubmit = async (e) => {
    e.preventDefault();
    const button = form.querySelector("button");
    button.disabled = true;
    try {
      const r = await fetch("/api/discovery/product", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          product_id: current,
          brand: form.elements.brand.value,
          slug: form.elements.slug.value,
          alts: [...form.querySelectorAll("[data-image-alt]")].map((i) => ({
            image_id: Number(i.dataset.imageAlt),
            alt: i.value,
          })),
        }),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      status.textContent =
        "Saved. Product is pending marketplace review. Previous URLs will redirect after approval.";
      await load();
    } catch (e) {
      status.textContent = e.message;
    } finally {
      button.disabled = false;
    }
  };
  document.addEventListener("click", (e) => {
    if (e.target.closest('[data-step="0"],[data-next="0"]')) load();
  });
  document.addEventListener("bongorabd:product-loaded", load);
  load();
})();
