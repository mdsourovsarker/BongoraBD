"use strict";
const $ = (s) => document.querySelector(s),
  escapeHTML = (s) =>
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
const money = (n) =>
  "৳" +
  (Number(n) / 100).toLocaleString("en-BD", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const params = new URLSearchParams(location.search);
let pid = Number(params.get("id")) || 0,
  product = null,
  images = [],
  variants = [],
  step = 0;
const info = (text, bad = false) => {
  $("#status").textContent = text;
  $("#status").style.color = bad ? "#ad3528" : "#007568";
};
async function api(path, body) {
  const r = await fetch(path, {
    credentials: "same-origin",
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const j = await r.json();
  if (!r.ok) throw Error(j.error || "Request failed");
  return j;
}
function show(n) {
  if (n > 0 && !pid) {
    info("প্রথমে Product Details Save করুন।", true);
    return;
  }
  step = n;
  for (let i = 0; i < 4; i++) {
    $("#step" + i).hidden = i !== n;
    document
      .querySelector(`[data-step="${i}"]`)
      .classList.toggle("selected", i === n);
  }
  if (n === 3) preview();
}
async function reload() {
  if (!pid) return;
  const data = await api("/api/seller/product-options?id=" + pid);
  product = data.product;
  images = data.images;
  variants = data.variants;
  const f = $("#baseForm");
  for (const name of [
    "name",
    "category",
    "description",
    "short_description",
    "stock",
  ])
    f.elements[name].value = product[name];
  f.elements.price.value = (product.price_paisa / 100).toFixed(2);
  $("#heading").textContent = "Edit product #" + pid;
  $("#product-code").textContent =
    "Public product code: " + (product.product_code || "Not assigned");
  gallery();
  variantTable();
  document.dispatchEvent(new Event("bongorabd:product-loaded"));
}
function gallery() {
  $("#gallery").innerHTML = images.length
    ? images
        .map(
          (i) =>
            `<div class="photo ${i.is_primary ? "primary-photo" : ""}"><img src="/uploads/${encodeURIComponent(i.image_name)}" alt="Product photo"><div class="buttons">${i.is_primary ? "<small>✓ Main image</small>" : `<button class="secondary" data-image-action="primary" data-id="${i.id}">Set main</button>`}<button class="secondary" data-image-action="left" data-id="${i.id}" title="Move image left">←</button><button class="secondary" data-image-action="right" data-id="${i.id}" title="Move image right">→</button><button class="secondary" data-image-action="delete" data-id="${i.id}">Delete</button></div></div>`,
        )
        .join("")
    : '<p class="sub">No images yet. Add your first photo.</p>';
}
function variantRow(v = {}) {
  return `<tr><td><input aria-label="SKU" data-key="sku" aria-label="Variant SKU" maxlength="40" placeholder="SKU-001" value="${escapeHTML(v.sku || "")}"></td><td><input aria-label="Size" data-key="size" aria-label="Variant size" maxlength="60" placeholder="M" value="${escapeHTML(v.size || "")}"></td><td><input aria-label="Color" data-key="color" aria-label="Variant colour" maxlength="60" placeholder="Blue" value="${escapeHTML(v.color || "")}"></td><td><input aria-label="Model" data-key="model" aria-label="Variant model" maxlength="60" placeholder="2026" value="${escapeHTML(v.model || "")}"></td><td><input aria-label="Price BDT" data-key="price" aria-label="Variant price in BDT" type="number" min="0.01" step="0.01" value="${v.price_paisa ? (v.price_paisa / 100).toFixed(2) : ""}"></td><td><input aria-label="Stock" data-key="stock" aria-label="Variant stock" type="number" min="0" step="1" value="${v.stock ?? 0}"></td><td><button type="button" data-remove-row title="Remove row">×</button></td></tr>`;
}
function variantTable() {
  $("#variantRows").innerHTML = variants.map(variantRow).join("");
}
function readVariants() {
  return [...$("#variantRows").querySelectorAll("tr")].map((row) => {
    const get = (k) => row.querySelector(`[data-key="${k}"]`).value.trim();
    return {
      sku: get("sku"),
      size: get("size"),
      color: get("color"),
      model: get("model"),
      price_paisa: Math.round(Number(get("price")) * 100),
      stock: Number(get("stock")),
    };
  });
}
function preview() {
  const d = Object.fromEntries(new FormData($("#baseForm"))),
    primary = images.find((i) => i.is_primary) || images[0];
  const chosen = readVariants();
  $("#preview").innerHTML =
    `<div class="preview-card">${primary ? `<img src="/uploads/${encodeURIComponent(primary.image_name)}" alt="Main product image">` : '<div class="photo">No photo yet</div>'}<div><p class="eyebrow">${escapeHTML(d.category)}</p><h3>${escapeHTML(d.name)}</h3><strong>${money(Math.round(Number(d.price) * 100))}</strong><p>${escapeHTML(d.short_description || "")}</p><p>${escapeHTML(d.description)}</p><p class="sub">${chosen.length ? chosen.length + " variants · " + chosen.reduce((a, v) => a + v.stock, 0) + " total stock" : escapeHTML(d.stock) + " stock · standard product"}</p><p class="sub">Pending Admin Approval</p></div></div>`;
}
document
  .querySelectorAll("[data-step]")
  .forEach((b) =>
    b.addEventListener("click", () => show(Number(b.dataset.step))),
  );
document
  .querySelectorAll("[data-next]")
  .forEach((b) =>
    b.addEventListener("click", () => show(Number(b.dataset.next))),
  );
$("#baseForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.currentTarget,
    btn = f.querySelector("[type=submit]");
  btn.disabled = true;
  try {
    const d = Object.fromEntries(new FormData(f));
    const payload = {
      name: d.name.trim(),
      category: d.category.trim(),
      description: d.description.trim(),
      short_description: (d.short_description || "").trim(),
      price_paisa: Math.round(Number(d.price) * 100),
      stock: Number(d.stock),
      ...(pid ? { product_id: pid } : {}),
    };
    const r = await api(
      pid ? "/api/seller/product-edit" : "/api/seller/product-create",
      payload,
    );
    if (!pid) {
      pid = r.product_id;
      history.replaceState({}, "", `/advanced-product.html?id=${pid}`);
    }
    await reload();
    if (r.product_code) {
      $("#product-code").textContent = "Public product code: " + r.product_code;
    }
    info("✓ Details saved · Admin review required");
    show(1);
  } catch (err) {
    info(err.message, true);
  } finally {
    btn.disabled = false;
  }
});
$("#photos").addEventListener("change", async (e) => {
  const files = [...e.target.files];
  e.target.value = "";
  for (const file of files) {
    if (file.size > 1000000) {
      info(`${file.name}: 1 MB maximum`, true);
      continue;
    }
    try {
      const base64 = await new Promise((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result).split(",")[1]);
        r.onerror = rej;
        r.readAsDataURL(file);
      });
      await api("/api/seller/product-gallery", {
        product_id: pid,
        action: "upload",
        image_base64: base64,
      });
      await reload();
      info("✓ Image uploaded");
    } catch (err) {
      info(err.message, true);
      break;
    }
  }
});
$("#gallery").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-image-action]");
  if (!b) return;
  if (
    b.dataset.imageAction === "delete" &&
    !confirm("Remove this image from the product gallery?")
  )
    return;
  try {
    if (["left", "right"].includes(b.dataset.imageAction)) {
      const ids = images.map((x) => x.id),
        index = ids.indexOf(Number(b.dataset.id)),
        other = index + (b.dataset.imageAction === "left" ? -1 : 1);
      if (other < 0 || other >= ids.length) return;
      [ids[index], ids[other]] = [ids[other], ids[index]];
      await api("/api/seller/product-gallery", {
        product_id: pid,
        action: "reorder",
        image_ids: ids,
      });
    } else {
      await api("/api/seller/product-gallery", {
        product_id: pid,
        action: b.dataset.imageAction,
        image_id: Number(b.dataset.id),
      });
    }
    await reload();
    info("✓ Gallery updated");
  } catch (err) {
    info(err.message, true);
  }
});
$("#addVariant").addEventListener("click", () => {
  $("#variantRows").insertAdjacentHTML("beforeend", variantRow());
});
$("#variantRows").addEventListener("click", (e) => {
  if (e.target.matches("[data-remove-row]")) e.target.closest("tr").remove();
});
$("#saveVariants").addEventListener("click", async () => {
  const rows = readVariants();
  if (!rows.length) {
    info("Add a variant or use Remove all variants.", true);
    return;
  }
  try {
    await api("/api/seller/product-variants", {
      product_id: pid,
      variants: rows,
    });
    await reload();
    info("✓ Variants saved. Admin approval required");
  } catch (err) {
    info(err.message, true);
  }
});
$("#clearVariants").addEventListener("click", async () => {
  if (
    !confirm("Remove all variants? Existing order history will be preserved.")
  )
    return;
  try {
    for (const v of variants)
      await api("/api/seller/product-variants", {
        product_id: pid,
        action: "delete",
        variant_id: v.id,
      });
    await reload();
    info("✓ All variants removed");
  } catch (err) {
    info(err.message, true);
  }
});
(async () => {
  try {
    const me = await api("/api/me");
    if (!["seller", "seller_staff"].includes(me.user?.role)) {
      location.href = "/seller-signin.html";
      return;
    }
    if (me.user.role === "seller_staff")
      document
        .querySelectorAll('a[href="/seller.html"]')
        .forEach((a) => (a.href = "/seller-staff.html"));
    if (pid) await reload();
    info(
      pid
        ? "Product loaded · Changes require approval"
        : "Ready to create a product",
    );
  } catch (err) {
    info(err.message, true);
  }
})();

// V0.8.9: controlled category hierarchy, local drafts and live preview.
let studioCategories = [],
  liveMode = "card",
  draftTimer;
const studioDraftKey = "bongora-product-draft-" + (pid || "new");
function setCategoryOptions(existing = "") {
  const mains = studioCategories.filter((c) => !c.parent_id),
    main = $("#mainCategory"),
    sub = $("#subCategory");
  let selected = studioCategories.find((c) => c.name === existing);
  let selectedMain = selected
    ? selected.parent_id || selected.id
    : Number(main.value) || 0;
  main.innerHTML =
    '<option value="">Choose main category</option>' +
    mains
      .map((c) => `<option value="${c.id}">${escapeHTML(c.name)}</option>`)
      .join("");
  if (selectedMain) main.value = String(selectedMain);
  updateSubcategories(selected ? selected.id : 0);
}
function updateSubcategories(selectedId = 0) {
  const mainId = Number($("#mainCategory").value),
    subs = studioCategories.filter((c) => c.parent_id === mainId);
  $("#subCategory").innerHTML =
    '<option value="">Use main category</option>' +
    subs
      .map((c) => `<option value="${c.id}">${escapeHTML(c.name)}</option>`)
      .join("");
  if (selectedId && subs.some((c) => c.id === selectedId))
    $("#subCategory").value = String(selectedId);
  updateCategoryValue();
}
function updateCategoryValue() {
  const id =
    Number($("#subCategory").value) || Number($("#mainCategory").value);
  $("#categoryValue").value =
    studioCategories.find((c) => c.id === id)?.name || "";
  renderLivePreview();
}
async function loadStudioCategories() {
  try {
    const result = await api("/api/seller/categories");
    studioCategories = result.categories;
    setCategoryOptions($("#categoryValue").value);
  } catch (e) {
    info("Category list: " + e.message, true);
  }
}
$("#mainCategory").addEventListener("change", () => updateSubcategories());
$("#subCategory").addEventListener("change", updateCategoryValue);
$("#toggleCategoryRequest").addEventListener("click", () => {
  $("#categoryRequest").hidden = !$("#categoryRequest").hidden;
});
$("#submitCategoryRequest").addEventListener("click", async () => {
  const name = $("#newSubcategory").value.trim(),
    parent_id = Number($("#mainCategory").value);
  if (!parent_id || name.length < 3) {
    info("Choose a main category and enter at least 3 characters.", true);
    return;
  }
  try {
    const r = await api("/api/seller/category-request", { name, parent_id });
    info("✓ " + r.message);
    $("#newSubcategory").value = "";
    $("#categoryRequest").hidden = true;
  } catch (e) {
    info(e.message, true);
  }
});
function studioFields() {
  return Object.fromEntries(new FormData($("#baseForm")));
}
function renderLivePreview() {
  const d = studioFields(),
    primary = images.find((i) => i.is_primary) || images[0],
    variantInputs = [...$("#variantRows").querySelectorAll("tr")];
  const image = primary
    ? `<img src="/uploads/${encodeURIComponent(primary.image_name)}" alt="Product image">`
    : "Upload an image to preview";
  const description = escapeHTML(
    d.description || "Your full product description will appear here.",
  );
  const summary = escapeHTML(
    d.short_description || "Add a short product summary.",
  );
  const name = escapeHTML(d.name || "Your product name");
  const price = Number(d.price) || 0;
  const variantInfo = variantInputs.length
    ? `${variantInputs.length} variant(s) configured`
    : `${escapeHTML(d.stock || "0")} in stock`;
  $("#livePreview").innerHTML =
    `<div class="live-product"><div class="live-image">${image}</div><p class="preview-category">${escapeHTML(d.category || "Choose a category")}</p><h3>${name}</h3><p>${summary}</p><div class="price">৳${price.toLocaleString("en-BD", { minimumFractionDigits: 2 })}</div>${liveMode === "details" ? `<p>${description}</p><p>${variantInfo}</p><p>Size / Color options will appear after saving variants.</p>` : ""}</div>`;
  const checks = [
    d.name?.trim().length >= 3,
    !!d.category,
    price > 0,
    d.description?.trim().length >= 30 &&
      d.short_description?.trim().length >= 10,
    Number(d.stock) > 0 || variantInputs.length > 0,
    images.length > 0,
  ];
  const quality = Math.round(
    (checks.filter(Boolean).length / checks.length) * 100,
  );
  $("#qualityValue").textContent = quality + "%";
  $("#qualityBar").style.width = quality + "%";
  $("#qualityTips").textContent =
    quality === 100
      ? "✓ Essential listing information is complete."
      : "Tip: Add a clear title, category, price, 30+ character description, stock and a product image.";
  $("#seoTitle").textContent = (d.name || "Your product title") + " | BongoraBD";
  $("#seoDescription").textContent = (
    d.short_description ||
    d.description ||
    "Product details and price on BongoraBD."
  ).slice(0, 155);
}
document.querySelectorAll("[data-preview-mode]").forEach((b) =>
  b.addEventListener("click", () => {
    liveMode = b.dataset.previewMode;
    document
      .querySelectorAll("[data-preview-mode]")
      .forEach((x) => x.classList.toggle("selected", x === b));
    renderLivePreview();
  }),
);
function saveLocalDraft() {
  if (pid) return; // Never overwrite persisted products with browser-only draft data.
  try {
    localStorage.setItem(
      studioDraftKey,
      JSON.stringify({
        fields: studioFields(),
        savedAt: new Date().toISOString(),
      }),
    );
    $("#draftStatus").textContent = "Local draft saved on this device";
  } catch (e) {
    $("#draftStatus").textContent = "Unable to save local draft";
  }
}
$("#baseForm").addEventListener("input", () => {
  renderLivePreview();
  clearTimeout(draftTimer);
  draftTimer = setTimeout(saveLocalDraft, 700);
});
$("#baseForm").addEventListener("change", () => {
  renderLivePreview();
  clearTimeout(draftTimer);
  draftTimer = setTimeout(saveLocalDraft, 700);
});
$("#variantRows").addEventListener("input", renderLivePreview);
$("#clearDraft").addEventListener("click", () => {
  if (confirm("Clear the browser-only unsaved draft?")) {
    localStorage.removeItem(studioDraftKey);
    $("#draftStatus").textContent = "Local draft cleared";
  }
});
const _oldReload = reload;
reload = async function () {
  await _oldReload();
  if (studioCategories.length) setCategoryOptions(product?.category || "");
  renderLivePreview();
};
const _oldGallery = gallery;
gallery = function () {
  _oldGallery();
  renderLivePreview();
};
const _oldVariantTable = variantTable;
variantTable = function () {
  _oldVariantTable();
  renderLivePreview();
};
(async () => {
  await loadStudioCategories();
  if (pid) {
    try {
      await reload();
    } catch (e) {
      info(e.message, true);
    }
  } else {
    try {
      const raw = localStorage.getItem(studioDraftKey);
      if (raw) {
        const draft = JSON.parse(raw);
        for (const [key, val] of Object.entries(draft.fields || {})) {
          if ($("#baseForm").elements[key])
            $("#baseForm").elements[key].value = val;
        }
        setCategoryOptions(draft.fields?.category || "");
        $("#draftStatus").textContent = "Unsaved local draft restored";
      }
    } catch (e) {}
  }
  renderLivePreview();
})();

// v0.9.0: explicit variant commit and seller request tracking.
async function commitVariantChanges() {
  if (!pid) {
    info("Save product details before adding variants.", true);
    return false;
  }
  const rows = readVariants();
  try {
    if (rows.length) {
      await api("/api/seller/product-variants", {
        product_id: pid,
        variants: rows,
      });
    } else if (variants.length) {
      info("Use Remove all variants to delete existing options.", true);
      return false;
    }
    await reload();
    $("#variantSaveStatus").textContent =
      "✓ Variant changes saved. Product is awaiting admin approval.";
    info("✓ Product and variants saved. Await admin review.");
    return true;
  } catch (err) {
    info(err.message, true);
    $("#variantSaveStatus").textContent =
      "Could not save variants: " + err.message;
    return false;
  }
}
$("#saveAndFinish").addEventListener("click", async () => {
  if (await commitVariantChanges()) show(3);
});
$("#finishProduct").addEventListener("click", () => {
  location.href = "/seller.html";
});
$("#variantRows").addEventListener("input", () => {
  $("#variantSaveStatus").textContent =
    "● Unsaved variant changes — click Save variants.";
});
async function showSellerCategoryRequests() {
  try {
    const r = await api("/api/seller/category-requests");
    const el = $("#sellerRequestList");
    if (!el) return;
    el.innerHTML =
      (r.requests || [])
        .slice(0, 8)
        .map(
          (x) =>
            `<p class="hint">${escapeHTML(x.name)} — <strong>${escapeHTML(x.status)}</strong> (Request #${x.id})</p>`,
        )
        .join("") || '<p class="hint">No requests submitted yet.</p>';
  } catch (err) {
    info("Request status: " + err.message, true);
  }
}
const oldCategoryRequestButton = $("#submitCategoryRequest");
oldCategoryRequestButton.addEventListener("click", () =>
  setTimeout(showSellerCategoryRequests, 650),
);
showSellerCategoryRequests();

(() => {
  const tabs = [...document.querySelectorAll("[data-step]")];
  const sync = () => {
    document.body.classList.toggle(
      "studio-preview-mode",
      !!tabs[3]?.classList.contains("selected"),
    );
    tabs.forEach((b, i) => {
      b.setAttribute("role", "tab");
      b.setAttribute("aria-selected", String(b.classList.contains("selected")));
      b.tabIndex = b.classList.contains("selected") ? 0 : -1;
      b.setAttribute("aria-controls", "step" + i);
      b.id = "studio-tab-" + i;
      const panel = document.getElementById("step" + i);
      if (panel) {
        panel.setAttribute("role", "tabpanel");
        panel.setAttribute("aria-labelledby", b.id);
      }
    });
  };
  tabs.forEach((b, i) => {
    b.addEventListener("click", () => queueMicrotask(sync));
    b.addEventListener("keydown", (e) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
      e.preventDefault();
      let n =
        e.key === "Home"
          ? 0
          : e.key === "End"
            ? tabs.length - 1
            : (i + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) %
              tabs.length;
      tabs[n].focus();
      tabs[n].click();
    });
  });
  sync();
})();
