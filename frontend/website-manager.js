"use strict";
window.BongoraWebsiteManager = async function (content, toolbar, api, notify) {
  content.innerHTML = '<div class="note">Website Settings লোড হচ্ছে…</div>';
  toolbar.innerHTML =
    '<a href="/" target="_blank" rel="noopener" class="button secondary" style="text-decoration:none">↗ Preview Homepage</a>';
  try {
    const [{ settings: s }, { products }, { categories }] = await Promise.all([
      api("/api/admin/website-settings"),
      api("/api/admin/website-products"),
      api("/api/admin/categories"),
    ]);
    const fields = [
      ["announcement", "Top Announcement", "text"],
      ["hero_title", "Homepage Banner Heading", "text"],
      ["hero_description", "Banner Description", "textarea"],
      ["featured_title", "Featured Section Title", "text"],
      ["recommendation_title", "Recommendation Section Title", "text"],
      ["homepage_meta_title", "Homepage SEO Title", "text"],
      ["homepage_meta_description", "Homepage Meta Description", "textarea"],
      ["hidden_categories", "Hide Categories (comma separated)", "text"],
      ["category_order", "Category Order (names separated by commas)", "text"],
      ["category_section_title", "Category Section Heading", "text"],
      ["hero_button_text", "Homepage Main Button Text", "text"],
      [
        "flash_product_ids",
        "Flash Sale Approved Product IDs (comma separated)",
        "text",
      ],
      ["flash_discount_percent", "Flash Sale Discount % (0–90)", "text"],
      [
        "flash_start_utc",
        "Flash Start (ISO 8601, e.g. 2026-11-01T10:00:00+06:00)",
        "text",
      ],
      [
        "flash_end_utc",
        "Flash End (ISO 8601, e.g. 2026-11-02T10:00:00+06:00)",
        "text",
      ],
      [
        "shipping_dhaka_paisa",
        "Dhaka Shipping Fee (paisa: 6000 = ৳60)",
        "text",
      ],
      [
        "shipping_outside_paisa",
        "Outside Dhaka Shipping Fee (paisa: 12000 = ৳120)",
        "text",
      ],
    ];
    const esc = (x) =>
      String(x ?? "").replace(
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
    const control = (k, label, type) =>
      `<label>${label}${type === "textarea" ? `<textarea name="${k}" maxlength="500">${esc(s[k])}</textarea>` : `<input name="${k}" maxlength="250" value="${esc(s[k])}">`}</label>`;
    const choices = products
      .map(
        (p) =>
          `<label class="website-product-choice"><input type="checkbox" value="${p.id}" ${
            s.featured_product_ids
              .split(",")
              .map((x) => x.trim())
              .includes(String(p.id))
              ? "checked"
              : ""
          }> #${p.id} ${esc(p.name)} <small>(${esc(p.category)})</small></label>`,
      )
      .join("");
    content.innerHTML = `<div class="website-intro"><h3>Website Management</h3><p>এখান থেকে Homepage-এর লেখা, Section Visibility, Featured Products এবং SEO নিয়ন্ত্রণ করুন। পরিবর্তন Save করলে Homepage-এ দেখা যাবে।</p></div><form id="website-form" class="website-form"><div class="website-group"><h3>✦ Homepage Content</h3><div class="form-grid">${fields
      .slice(0, 5)
      .map((f) => control(...f))
      .join(
        "",
      )}</div></div><div class="website-group"><h3>▦ Sections & Categories</h3><div class="website-toggles">${[
      ["show_featured", "Featured Products"],
      ["show_categories", "Categories"],
      ["show_recommendations", "Just For You"],
    ]
      .map(
        ([k, label]) =>
          `<label><input type="checkbox" name="${k}" ${s[k] === "1" ? "checked" : ""}> ${label}</label>`,
      )
      .join("")}</div><div class="form-grid">${fields
      .slice(7, 11)
      .map((f) => control(...f))
      .join(
        "",
      )}</div></div><div class="website-group"><h3>▦ Category Management</h3><p class="form-note">Manage category labels, ordering and visibility. A category with existing products cannot be renamed or deleted; hide it instead.</p><div id="category-editor"><div id="category-form" class="form-grid"><input type="hidden" name="id" value="0"><label>Category name<input name="name" required minlength="2" maxlength="80" placeholder="Fashion"></label><label>Short description<input name="description" maxlength="250" placeholder="Fashion and accessories"></label><label>Icon / emoji<input name="icon" maxlength="8" value="◈"></label><label>Display order<input name="position" type="number" min="0" max="9999" value="100"></label><label>Category Image (optional)<input name="image_file" type="file" accept="image/png,image/jpeg,image/webp"></label><label>Parent Category<select name="parent_id"><option value="0">Top-level category</option></select></label><label>Visibility<select name="visible"><option value="1">Visible</option><option value="0">Hidden</option></select></label><button type="button" data-category-save class="button">Save Category</button><button type="button" data-category-new class="button secondary">New Category</button></div><div id="category-list"></div></div></div><div class="website-group"><h3>⚡ Timed Flash Sale</h3><p class="form-note">Only approved products (max 12). Include timezone (+06:00) in start and end time. Outside this period, normal price applies.</p><div class="form-grid">${fields
      .slice(11, 15)
      .map((f) => control(...f))
      .join(
        "",
      )}</div></div><div class="website-group"><h3>🚚 Shipping Rate Management</h3><p class="form-note">Rates in paisa. 100 paisa = ৳1. Applied to COD quote and saved order.</p><div class="form-grid">${fields
      .slice(15)
      .map((f) => control(...f))
      .join(
        "",
      )}</div></div><div class="website-group"><h3>★ Featured Products</h3><p class="form-note">শুধু Approved Products নির্বাচন করা যাবে। সর্বোচ্চ ১২টি। কিছু না বাছলে সর্বশেষ Approved Products দেখাবে।</p><div class="website-choices">${choices || "<p>এখনো Approved Product নেই।</p>"}</div></div><div class="website-group"><h3>⌕ Search Engine Settings</h3><div class="form-grid">${fields
      .slice(5, 7)
      .map((f) => control(...f))
      .join(
        "",
      )}</div></div><div class="website-save"><button class="button" type="submit">Save Website Changes</button><span id="website-status" role="status"></span></div></form>`;
    // V0.8.7: separate professional workspaces, one editable panel at a time.
    const mainForm = content.querySelector("#website-form");
    const groups = [...mainForm.querySelectorAll(":scope > .website-group")];
    const descriptions = [
      "Announcement, heading and copy",
      "Show or hide homepage sections",
      "Add, edit and organize categories",
      "Time-based product discounts",
      "Dhaka and outside-Dhaka delivery fees",
      "Curate up to 12 products",
      "Search preview and meta descriptions",
    ];
    const icons = ["✦", "▦", "◈", "⚡", "🚚", "★", "⌕"];
    const labels = [
      "Homepage Content",
      "Sections & Categories",
      "Category Management",
      "Timed Flash Sale",
      "Shipping Rates",
      "Featured Products",
      "SEO Settings",
    ];
    groups.forEach((g) => (g.hidden = true));
    mainForm.querySelector(".website-save").hidden = true;
    const shell = document.createElement("div");
    shell.className = "cms-shell";
    const cards = document.createElement("div");
    cards.className = "cms-cards";
    const workspace = document.createElement("section");
    workspace.className = "cms-workspace";
    workspace.hidden = true;
    shell.append(cards, workspace);
    mainForm.prepend(shell);
    let selected = -1;
    function showPanel(index) {
      selected = index;
      cards.hidden = true;
      workspace.hidden = false;
      workspace.replaceChildren();
      const head = document.createElement("div");
      head.className = "cms-workspace-header";
      const back = document.createElement("button");
      back.type = "button";
      back.className = "button secondary";
      back.textContent = "← All Settings";
      back.addEventListener("click", () => {
        workspace.hidden = true;
        cards.hidden = false;
        selected = -1;
      });
      const heading = document.createElement("h3");
      heading.textContent = icons[index] + " " + labels[index];
      head.append(back, heading);
      workspace.append(head);
      groups[index].hidden = false;
      workspace.append(groups[index]);
      if (index !== 2) {
        const save = mainForm.querySelector(".website-save");
        save.hidden = false;
        workspace.append(save);
      }
      cards
        .querySelectorAll("button")
        .forEach((b, i) =>
          b.setAttribute("aria-expanded", String(i === index)),
        );
    }
    labels.forEach((label, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cms-card";
      btn.innerHTML = `<span class="cms-card-icon">${icons[i]}</span><span class="cms-card-title">${label}</span><span class="cms-card-desc">${descriptions[i]}</span><span class="cms-card-arrow">Open settings →</span>`;
      btn.addEventListener("click", () => showPanel(i));
      cards.append(btn);
    });
    const bannerBtn = document.createElement("button");
    bannerBtn.type = "button";
    bannerBtn.className = "cms-card";
    bannerBtn.innerHTML =
      '<span class="cms-card-icon">▧</span><span class="cms-card-title">Banner & Slider</span><span class="cms-card-desc">Upload images and manage homepage promotions</span><span class="cms-card-arrow">Open settings →</span>';
    cards.insertBefore(bannerBtn, cards.children[1]);
    const backupBtn = document.createElement("button");
    backupBtn.type = "button";
    backupBtn.className = "cms-card";
    backupBtn.innerHTML =
      '<span class="cms-card-icon">◉</span><span class="cms-card-title">Backup & Data Safety</span><span class="cms-card-desc">Download a snapshot of your database and uploaded images</span><span class="cms-card-arrow">Open backup tools →</span>';
    cards.append(backupBtn);
    backupBtn.addEventListener("click", () => {
      cards.hidden = true;
      workspace.hidden = false;
      workspace.replaceChildren();
      const back = document.createElement("button");
      back.type = "button";
      back.className = "button secondary";
      back.textContent = "← All Settings";
      back.onclick = () => {
        workspace.hidden = true;
        cards.hidden = false;
      };
      const panel = document.createElement("div");
      panel.className = "website-group";
      panel.innerHTML =
        '<h3>Backup & Data Safety</h3><p>Download a consistent backup of your SQLite database and uploaded images. Keep it in a safe private location.</p><p><a class="button" href="/api/admin/backup" download="BongoraBD_Backup.zip">↓ Download Complete Backup</a></p><p class="form-note">Restore is intentionally offline-only: stop the server, back up the current data, then restore from a trusted archive using the documented procedure. Never restore over a running server.</p>';
      workspace.append(back, panel);
    });
    // Banner management uses independent authenticated endpoints.
    const bannerPanel = document.createElement("div");
    bannerPanel.className = "website-group";
    bannerPanel.innerHTML = `<h3>Banner & Slider Management</h3><p class="form-note">Add up to 8 visible banners. PNG/JPEG/WebP up to 1 MB. Safe local links only.</p>
      <div id="banner-editor" class="form-grid">
      <input type="hidden" name="id" value="0"><label>Banner Title<input name="title" maxlength="120" required placeholder="Discover something new"></label>
      <label>Short Description<textarea name="description" maxlength="500"></textarea></label>
      <label>Button Label<input name="button_label" maxlength="40" value="Shop now"></label>
      <label>Button Link<input name="button_url" value="/products.html" placeholder="/products.html"></label>
      <label>Display Order<input name="position" type="number" min="0" max="9999" value="100"></label>
      <label>Visibility<select name="visible"><option value="1">Visible</option><option value="0">Hidden</option></select></label>
      <label>Banner Image<input type="file" name="image_file" accept="image/png,image/jpeg,image/webp"></label>
      <button type="button" class="button" id="bannerSave">Save Banner</button><button type="button" class="button secondary" id="bannerNew">New Banner</button>
      </div><div id="bannerList"></div>`;
    let banners = [];
    const editor = bannerPanel.querySelector("#banner-editor");
    const refreshBanners = async () => {
      banners = (await api("/api/admin/banners")).banners;
      bannerPanel.querySelector("#bannerList").innerHTML =
        banners
          .map(
            (b) =>
              `<div class="website-category-row"><span>${b.image_name ? `<img class="cms-thumb" src="/uploads/${esc(b.image_name)}" alt="">` : ""}<strong>${esc(b.title)}</strong> <small>${b.visible ? "Visible" : "Hidden"} · #${b.position}</small></span><span><button type="button" class="button secondary" data-banner-edit="${b.id}">Edit</button> <button type="button" class="button secondary" data-banner-delete="${b.id}">Delete</button></span></div>`,
          )
          .join("") ||
        '<p class="form-note">No banners yet. Add your first promotion above.</p>';
    };
    const toBase64 = (file) =>
      new Promise((resolve, reject) => {
        if (file.size > 1_000_000) {
          reject(Error("Maximum image size is 1 MB"));
          return;
        }
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1]);
        reader.onerror = () => reject(Error("Image could not be read"));
        reader.readAsDataURL(file);
      });
    bannerPanel.querySelector("#bannerNew").addEventListener("click", () => {
      editor.querySelectorAll("[name]").forEach((el) => {
        if (el.type === "file") el.value = "";
        else
          el.value =
            {
              id: "0",
              button_label: "Shop now",
              button_url: "/products.html",
              position: "100",
              visible: "1",
            }[el.name] ?? "";
      });
    });
    bannerPanel
      .querySelector("#bannerSave")
      .addEventListener("click", async () => {
        try {
          const payload = Object.fromEntries(
            [...editor.querySelectorAll("[name]")]
              .filter((el) => el.type !== "file")
              .map((el) => [el.name, el.value]),
          );
          const file = editor.querySelector('[name="image_file"]').files[0];
          if (file) payload.image_base64 = await toBase64(file);
          await api("/api/admin/banners/save", "POST", payload);
          await refreshBanners();
          bannerPanel.querySelector("#bannerNew").click();
          notify("Banner saved");
        } catch (e) {
          notify(e.message);
        }
      });
    bannerPanel
      .querySelector("#bannerList")
      .addEventListener("click", async (e) => {
        const edit = e.target.closest("[data-banner-edit]"),
          del = e.target.closest("[data-banner-delete]");
        if (edit) {
          const b = banners.find(
            (x) => x.id === Number(edit.dataset.bannerEdit),
          );
          if (!b) return;
          for (const key of [
            "id",
            "title",
            "description",
            "button_label",
            "button_url",
            "position",
            "visible",
          ])
            editor.querySelector('[name="' + key + '"]').value = b[key];
          editor.scrollIntoView({ behavior: "smooth" });
        }
        if (del && confirm("Delete this banner?")) {
          try {
            await api("/api/admin/banners/delete", "POST", {
              id: Number(del.dataset.bannerDelete),
            });
            await refreshBanners();
            notify("Banner deleted");
          } catch (err) {
            notify(err.message);
          }
        }
      });
    bannerBtn.addEventListener("click", async () => {
      cards.hidden = true;
      workspace.hidden = false;
      workspace.replaceChildren();
      const back = document.createElement("button");
      back.type = "button";
      back.className = "button secondary";
      back.textContent = "← All Settings";
      back.onclick = () => {
        workspace.hidden = true;
        cards.hidden = false;
      };
      workspace.append(back, bannerPanel);
      try {
        await refreshBanners();
      } catch (err) {
        notify(err.message);
      }
    });

    const catForm = content.querySelector("#category-form");
    const catList = content.querySelector("#category-list");
    const renderCats = (items) => {
      catList.innerHTML =
        items
          .map(
            (c) =>
              `<div class="website-category-row"><span>${c.image_name ? `<img class="cms-thumb" src="/uploads/${esc(c.image_name)}" alt="">` : esc(c.icon)} <strong>${esc(c.name)}</strong> <small>${c.visible ? "Visible" : "Hidden"} · #${c.position}</small></span><span><button class="button secondary" type="button" data-cat-edit="${c.id}">Edit</button> <button class="button secondary" type="button" data-cat-delete="${c.id}">Delete</button></span></div>`,
          )
          .join("") ||
        "<p>No managed categories yet. Existing product categories will still appear automatically.</p>";
    };
    let currentCats = categories;
    const updateParents = () => {
      const select = catForm.querySelector('[name="parent_id"]');
      select.innerHTML =
        '<option value="0">Top-level category</option>' +
        currentCats
          .filter((c) => !c.parent_id)
          .map((c) => `<option value="${c.id}">${esc(c.name)}</option>`)
          .join("");
    };
    updateParents();
    renderCats(currentCats);
    const refreshCats = async () => {
      currentCats = (await api("/api/admin/categories")).categories;
      renderCats(currentCats);
      updateParents();
    };
    catForm
      .querySelector("[data-category-save]")
      .addEventListener("click", async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const data = Object.fromEntries(
          [...catForm.querySelectorAll("[name]")]
            .filter((el) => el.type !== "file")
            .map((el) => [el.name, el.value]),
        );
        try {
          const file = catForm.querySelector('[name="image_file"]').files[0];
          if (file) data.image_base64 = await toBase64(file);
          await api("/api/admin/categories/save", "POST", data);
          await refreshCats();
          catForm.querySelector("[data-category-new]").click();
          notify("Category saved");
        } catch (err) {
          notify(err.message);
        }
      });
    catForm
      .querySelector("[data-category-new]")
      .addEventListener("click", () => {
        for (const el of catForm.querySelectorAll("[name]"))
          el.value =
            {
              id: "0",
              icon: "◈",
              position: "100",
              visible: "1",
              parent_id: "0",
            }[el.name] ?? "";
      });
    catList.addEventListener("click", async (e) => {
      const edit = e.target.closest("[data-cat-edit]"),
        del = e.target.closest("[data-cat-delete]");
      if (edit) {
        const c = currentCats.find(
          (x) => x.id === Number(edit.dataset.catEdit),
        );
        if (!c) return;
        for (const key of [
          "id",
          "name",
          "description",
          "icon",
          "position",
          "visible",
          "parent_id",
        ])
          catForm.querySelector('[name="' + key + '"]').value = c[key] ?? "0";
        catForm.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      if (del) {
        if (
          !confirm(
            "Delete this category? Categories with products cannot be deleted.",
          )
        )
          return;
        try {
          await api("/api/admin/categories/delete", "POST", {
            id: Number(del.dataset.catDelete),
          });
          await refreshCats();
          notify("Category deleted");
        } catch (err) {
          notify(err.message);
        }
      }
    });
    const form = content.querySelector("#website-form");
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const button = form.querySelector("button[type=submit]");
      button.disabled = true;
      try {
        const data = {};
        fields.forEach(
          ([key]) => (data[key] = form.elements.namedItem(key).value.trim()),
        );
        ["show_featured", "show_categories", "show_recommendations"].forEach(
          (k) => (data[k] = form.elements.namedItem(k).checked ? "1" : "0"),
        );
        const ids = [
          ...form.querySelectorAll(".website-product-choice input:checked"),
        ].map((x) => x.value);
        if (ids.length > 12)
          throw Error("সর্বোচ্চ ১২টি Featured Product নির্বাচন করুন।");
        data.featured_product_ids = ids.join(",");
        await api("/api/admin/website-settings", "POST", data);
        form.querySelector("#website-status").textContent =
          "✓ Saved! Homepage refresh করে দেখুন।";
        notify("Website Settings Saved");
      } catch (err) {
        form.querySelector("#website-status").textContent = err.message;
        notify(err.message);
      } finally {
        button.disabled = false;
      }
    });
  } catch (err) {
    content.innerHTML =
      '<div class="empty">' +
      String(err.message).replace(/[<>&]/g, "") +
      "</div>";
  }
};
