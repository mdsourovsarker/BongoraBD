"use strict";
const mfaPanel = document.getElementById("mfaPanel");
const mfaSetup = document.getElementById("mfaSetup");
const mfaEnrollment = document.getElementById("mfaEnrollment");
const mfaMessage = document.getElementById("mfaMessage");
const applicationMessage = document.getElementById("applicationMessage");
const applicationList = document.getElementById("applicationList");
const productMessage = document.getElementById("productMessage");
const productList = document.getElementById("productList");
const categoryMessage = document.getElementById("categoryMessage");
const categoryList = document.getElementById("categoryList");
const categoryForm = document.getElementById("categoryForm");
const websiteSettingsForm = document.getElementById("websiteSettingsForm");
const websiteSettingsMessage = document.getElementById("websiteSettingsMessage");
const bannerForm = document.getElementById("bannerForm");
const bannerMessage = document.getElementById("bannerMessage");
const bannerList = document.getElementById("bannerList");
const storeRequestMessage = document.getElementById("storeRequestMessage");
const storeRequestList = document.getElementById("storeRequestList");

function money(paisa) {
  return `৳${(Number(paisa || 0) / 100).toLocaleString("en-BD", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function showMessage(element, text) {
  element.textContent = text;
  element.classList.add("show");
}

async function postJson(path, data) {
  const response = await fetch(path, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Request failed");
  return result;
}

async function loadProducts() {
  productList.replaceChildren();
  productMessage.textContent = "Loading products…";
  try {
    const response = await fetch("/api/admin/products", {
      credentials: "same-origin",
      cache: "no-store",
    });
    const result = await response.json();
    if (response.status === 401) {
      location.href = "/admin-login.html";
      return;
    }
    if (response.status === 403 && result.mfa_enrollment_required) {
      productMessage.textContent = "Enable MFA to review products.";
      return;
    }
    if (!response.ok) throw new Error(result.error || "Could not load products");
    if (!result.products.length) {
      productMessage.textContent = "No products awaiting review.";
      return;
    }
    productMessage.textContent = `${result.products.length} product(s) awaiting review`;
    for (const product of result.products) {
      const card = document.createElement("article");
      card.className = "application";
      const heading = document.createElement("h3");
      heading.textContent = product.name;
      const details = document.createElement("p");
      details.textContent = [
        `Store: ${product.store_name}`,
        `Category: ${product.category}${product.brand ? ` · ${product.brand}` : ""}`,
        `Price: ${money(product.price_paisa)} · stock ${product.stock} · ${product.status}`,
        product.short_description || product.description,
        `Submitted: ${product.created_at}`,
        product.rejection_reason ? `Rejection reason: ${product.rejection_reason}` : "",
      ].join("\n");
      const actions = document.createElement("div");
      actions.className = "actions";
      if (product.status === "pending") {
        for (const decision of ["approved", "rejected"]) {
          const button = document.createElement("button");
          button.type = "button";
          button.textContent = decision === "approved" ? "Approve product" : "Reject";
          if (decision === "approved") button.className = "approve";
          button.addEventListener("click", async () => {
            const reason = decision === "rejected"
              ? prompt("Enter a rejection reason (at least 5 characters):")
              : "";
            if (reason === null) return;
            if (decision === "rejected" && reason.trim().length < 5) {
              productMessage.textContent = "Enter a rejection reason of at least 5 characters.";
              return;
            }
            button.disabled = true;
            try {
              const reviewed = await postJson("/api/admin/product-review", {
                product_id: product.id,
                decision,
                reason,
              });
              productMessage.textContent = reviewed.message;
              await loadProducts();
            } catch (error) {
              productMessage.textContent = error.message || "Product review failed.";
              button.disabled = false;
            }
          });
          actions.append(button);
        }
      }
      card.append(heading, details, actions);
      productList.append(card);
    }
  } catch (error) {
    productMessage.textContent = error.message || "Could not load products.";
  }
}

async function loadCategories() {
  categoryList.replaceChildren();
  categoryMessage.textContent = "Loading categories…";
  try {
    const response = await fetch("/api/admin/categories", {
      credentials: "same-origin",
      cache: "no-store",
    });
    const result = await response.json();
    if (response.status === 401) {
      location.href = "/admin-login.html";
      return;
    }
    if (response.status === 403 && result.mfa_enrollment_required) {
      categoryMessage.textContent = "Enable MFA to manage categories.";
      return;
    }
    if (!response.ok) throw new Error(result.error || "Could not load categories");
    const parentSelect = document.getElementById("categoryParent");
    parentSelect.replaceChildren(new Option("Top-level category", ""));
    for (const category of result.categories) {
      if (category.parent_id === null && category.visible === 1) {
        parentSelect.add(new Option(category.name, String(category.id)));
      }
    }
    categoryMessage.textContent = `${result.categories.length} category(ies)`;
    for (const category of result.categories) {
      const card = document.createElement("article");
      card.className = "application";
      const heading = document.createElement("h3");
      heading.textContent = `${category.icon || "◈"} ${category.name}`;
      const details = document.createElement("p");
      const parent = result.categories.find((row) => row.id === category.parent_id);
      details.textContent = [
        `Status: ${category.visible ? "Visible" : "Hidden"} · position ${category.position}`,
        parent ? `Parent: ${parent.name}` : "Top-level category",
        category.description,
      ].join("\n");
      const actions = document.createElement("div");
      actions.className = "actions";
      const edit = document.createElement("button");
      edit.type = "button";
      edit.textContent = "Edit";
      edit.addEventListener("click", () => {
        categoryForm.dataset.categoryId = String(category.id);
        document.getElementById("categoryName").value = category.name;
        document.getElementById("categoryDescription").value = category.description;
        document.getElementById("categoryIcon").value = category.icon;
        document.getElementById("categoryPosition").value = String(category.position);
        document.getElementById("categoryVisible").value = String(category.visible);
        document.getElementById("categoryParent").value =
          category.parent_id === null ? "" : String(category.parent_id);
        document.getElementById("categorySubmit").textContent = "Save category";
        document.getElementById("cancelCategoryEdit").hidden = false;
        categoryForm.scrollIntoView({ behavior: "smooth", block: "start" });
      });
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Delete";
      remove.addEventListener("click", async () => {
        if (!confirm(`Delete category "${category.name}"?`)) return;
        remove.disabled = true;
        try {
          const deleted = await postJson("/api/admin/categories/delete", {
            id: category.id,
          });
          categoryMessage.textContent = deleted.message;
          await loadCategories();
        } catch (error) {
          categoryMessage.textContent = error.message || "Category could not be deleted.";
          remove.disabled = false;
        }
      });
      actions.append(edit, remove);
      card.append(heading, details, actions);
      categoryList.append(card);
    }
    if (!result.categories.length) addEmptyMessage(categoryList, "No categories.");
  } catch (error) {
    categoryMessage.textContent = error.message || "Could not load categories.";
  }
}

async function loadWebsiteSettings() {
  websiteSettingsMessage.textContent = "Loading homepage settings…";
  try {
    const response = await fetch("/api/admin/website-settings", {
      credentials: "same-origin",
      cache: "no-store",
    });
    const result = await response.json();
    if (response.status === 401) {
      location.href = "/admin-login.html";
      return;
    }
    if (response.status === 403 && result.mfa_enrollment_required) {
      websiteSettingsMessage.textContent = "Enable MFA to manage homepage settings.";
      return;
    }
    if (!response.ok) throw new Error(result.error || "Could not load homepage settings");
    for (const [key, value] of Object.entries(result.settings)) {
      const field = websiteSettingsForm.elements.namedItem(key);
      if (field) field.value = value;
    }
    websiteSettingsMessage.textContent = "Homepage settings loaded.";
  } catch (error) {
    websiteSettingsMessage.textContent = error.message || "Could not load homepage settings.";
  }
}

async function loadBanners() {
  bannerList.replaceChildren();
  bannerMessage.textContent = "Loading banners…";
  try {
    const response = await fetch("/api/admin/banners", {
      credentials: "same-origin",
      cache: "no-store",
    });
    const result = await response.json();
    if (response.status === 401) {
      location.href = "/admin-login.html";
      return;
    }
    if (response.status === 403 && result.mfa_enrollment_required) {
      bannerMessage.textContent = "Enable MFA to manage homepage banners.";
      return;
    }
    if (!response.ok) throw new Error(result.error || "Could not load banners");
    bannerMessage.textContent = `${result.banners.length} banner(s)`;
    for (const banner of result.banners) {
      const card = document.createElement("article");
      card.className = "application";
      const heading = document.createElement("h3");
      heading.textContent = banner.title;
      const details = document.createElement("p");
      details.textContent = [
        banner.description,
        `${banner.button_label} → ${banner.button_url}`,
        `Status: ${banner.visible ? "Visible" : "Hidden"} · position ${banner.position}`,
      ].join("\n");
      const actions = document.createElement("div");
      actions.className = "actions";
      const edit = document.createElement("button");
      edit.type = "button";
      edit.textContent = "Edit";
      edit.addEventListener("click", () => {
        for (const [key, value] of Object.entries(banner)) {
          const field = bannerForm.elements.namedItem(key);
          if (field) field.value = String(value ?? "");
        }
        document.getElementById("bannerSubmit").textContent = "Save banner";
        document.getElementById("cancelBannerEdit").hidden = false;
        bannerForm.scrollIntoView({ behavior: "smooth", block: "start" });
      });
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Delete";
      remove.addEventListener("click", async () => {
        if (!confirm(`Delete banner "${banner.title}"?`)) return;
        remove.disabled = true;
        try {
          const deleted = await postJson("/api/admin/banners/delete", { id: banner.id });
          bannerMessage.textContent = deleted.message;
          await loadBanners();
        } catch (error) {
          bannerMessage.textContent = error.message || "Banner could not be deleted.";
          remove.disabled = false;
        }
      });
      actions.append(edit, remove);
      card.append(heading, details, actions);
      bannerList.append(card);
    }
    if (!result.banners.length) addEmptyMessage(bannerList, "No homepage banners.");
  } catch (error) {
    bannerMessage.textContent = error.message || "Could not load banners.";
  }
}

async function loadStoreRequests() {
  storeRequestList.replaceChildren();
  storeRequestMessage.textContent = "Loading store requests…";
  try {
    const response = await fetch("/api/store-changes?status=pending", {
      credentials: "same-origin",
      cache: "no-store",
    });
    const result = await response.json();
    if (response.status === 401) {
      location.href = "/admin-login.html";
      return;
    }
    if (response.status === 403 && result.mfa_enrollment_required) {
      storeRequestMessage.textContent = "Enable MFA to review store requests.";
      return;
    }
    if (!response.ok) throw new Error(result.error || "Could not load store requests");
    storeRequestMessage.textContent = `${result.total} pending request(s)`;
    for (const request of result.requests) {
      const previous = JSON.parse(request.previous_json);
      const proposed = JSON.parse(request.proposed_json);
      const card = document.createElement("article");
      card.className = "application";
      const heading = document.createElement("h3");
      heading.textContent = `Request #${request.id} · ${request.store_name}`;
      const details = document.createElement("p");
      details.textContent = [
        `Current: ${previous.name} · ${previous.category}`,
        previous.about,
        `Proposed: ${proposed.name} · ${proposed.category}`,
        proposed.about,
        `Reason: ${request.reason}`,
        `Submitted by ${request.requester_name} · ${request.created_at}`,
      ].join("\n");
      const actions = document.createElement("div");
      actions.className = "actions";
      for (const decision of ["approved", "rejected"]) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = decision === "approved" ? "Approve changes" : "Reject request";
        if (decision === "approved") button.className = "approve";
        button.addEventListener("click", async () => {
          const note = prompt(
            decision === "rejected"
              ? "Enter a review note (at least 5 characters):"
              : "Optional review note:",
          );
          if (note === null) return;
          if (decision === "rejected" && note.trim().length < 5) {
            storeRequestMessage.textContent = "Enter a review note of at least 5 characters.";
            return;
          }
          button.disabled = true;
          try {
            const reviewed = await postJson("/api/store-changes/review", {
              request_id: request.id,
              decision,
              note,
            });
            storeRequestMessage.textContent = reviewed.message;
            await loadStoreRequests();
          } catch (error) {
            storeRequestMessage.textContent = error.message || "Store request review failed.";
            button.disabled = false;
          }
        });
        actions.append(button);
      }
      card.append(heading, details, actions);
      storeRequestList.append(card);
    }
    if (!result.requests.length) addEmptyMessage(storeRequestList, "No pending store requests.");
  } catch (error) {
    storeRequestMessage.textContent = error.message || "Could not load store requests.";
  }
}

async function loadApplications() {
  applicationList.replaceChildren();
  applicationMessage.textContent = "Loading applications…";
  try {
    const response = await fetch("/api/admin/applications", {
      credentials: "same-origin",
      cache: "no-store",
    });
    const result = await response.json();
    if (response.status === 401) {
      location.href = "/admin-login.html";
      return;
    }
    if (response.status === 403 && result.mfa_enrollment_required) {
      mfaPanel.hidden = false;
      applicationMessage.textContent = "Enable MFA to access seller applications.";
      document.getElementById("financeMessage").textContent =
        "Enable MFA before accessing financial operations.";
      return;
    }
    if (!response.ok) throw new Error(result.error || "Could not load applications");
    mfaPanel.hidden = true;
    await loadProducts();
    await loadCategories();
    await loadWebsiteSettings();
    await loadBanners();
    await loadStoreRequests();
    if (!result.applications.length) {
      applicationMessage.textContent = "No seller applications yet.";
      await loadFinance();
      return;
    }
    applicationMessage.textContent = `${result.applications.length} application(s)`;
    for (const application of result.applications) {
      const card = document.createElement("article");
      card.className = "application";
      const heading = document.createElement("h3");
      heading.textContent = application.shop;
      const details = document.createElement("p");
      details.textContent = [
        `Applicant: ${application.fullname} (${application.email})`,
        `Phone: ${application.phone}`,
        `Category: ${application.category}`,
        `Status: ${application.status}`,
        `Submitted: ${application.submitted_at}`,
        `About: ${application.about}`,
      ].join("\n");
      const actions = document.createElement("div");
      actions.className = "actions";
      if (application.status === "pending") {
        for (const decision of ["approved", "rejected"]) {
          const button = document.createElement("button");
          button.type = "button";
          button.textContent = decision === "approved" ? "Approve seller" : "Reject";
          if (decision === "approved") button.className = "approve";
          button.addEventListener("click", async () => {
            button.disabled = true;
            try {
              const result = await postJson("/api/admin/review", {
                application_id: application.id,
                decision,
              });
              showMessage(applicationMessage, result.message);
              await loadApplications();
            } catch (error) {
              showMessage(applicationMessage, error.message);
              button.disabled = false;
            }
          });
          actions.append(button);
        }
      }
      card.append(heading, details, actions);
      applicationList.append(card);
    }
    await loadFinance();
  } catch (error) {
    applicationMessage.textContent = error.message || "Could not load applications.";
  }
}

function addEmptyMessage(container, text) {
  const paragraph = document.createElement("p");
  paragraph.textContent = text;
  container.append(paragraph);
}

async function loadFinance() {
  const message = document.getElementById("financeMessage");
  const uncollected = document.getElementById("uncollected");
  const payouts = document.getElementById("payouts");
  const approvals = document.getElementById("financialApprovals");
  const balances = document.getElementById("balances");
  uncollected.replaceChildren();
  payouts.replaceChildren();
  approvals.replaceChildren();
  balances.replaceChildren();
  try {
    const [finance, queue] = await Promise.all([
      fetch("/api/finance", { credentials: "same-origin", cache: "no-store" })
        .then(async (response) => {
          const result = await response.json();
          if (!response.ok) throw new Error(result.error || "Finance unavailable");
          return result;
        }),
      fetch("/api/financial-approvals/requests?status=pending", {
        credentials: "same-origin",
        cache: "no-store",
      }).then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Approval queue unavailable");
        return result;
      }),
    ]);
    message.textContent = finance.scope;
    for (const balance of finance.balances) {
      const card = document.createElement("article");
      card.className = "application";
      const description = document.createElement("p");
      description.textContent =
        `${balance.store_name} · gross ${money(balance.gross_paisa)} · commission ${money(balance.commission_paisa)} · paid ${money(balance.paid_paisa)} · reserved ${money(balance.reserved_paisa)} · available ${money(balance.available_paisa)}`;
      card.append(description);
      balances.append(card);
    }
    if (!finance.balances.length) addEmptyMessage(balances, "No approved seller stores yet.");

    for (const item of finance.uncollected) {
      const card = document.createElement("article");
      card.className = "application";
      const description = document.createElement("p");
      description.textContent =
        `Order #${item.order_id}, item #${item.id} · ${item.store_name} · ${money(item.line_total_paisa)}`;
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "Record actual COD collection";
      button.addEventListener("click", async () => {
        const reference = prompt("Enter the actual cash receipt reference:");
        if (!reference) return;
        button.disabled = true;
        try {
          const result = await postJson("/api/finance/collect", {
            item_id: item.id,
            reference,
          });
          message.textContent = result.message;
          await loadFinance();
        } catch (error) {
          message.textContent = error.message;
          button.disabled = false;
        }
      });
      card.append(description, button);
      uncollected.append(card);
    }
    if (!finance.uncollected.length) addEmptyMessage(uncollected, "No delivered COD items awaiting collection.");

    for (const payout of finance.payouts) {
      const card = document.createElement("article");
      card.className = "application";
      const description = document.createElement("p");
      description.textContent =
        `Payout #${payout.id} · store #${payout.store_id} · ${money(payout.amount_paisa)} · ${payout.status}`;
      const actions = document.createElement("div");
      actions.className = "actions";
      const next = {
        requested: ["approved", "rejected"],
        approved: ["paid", "rejected"],
      }[payout.status] || [];
      for (const status of next) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = `Mark ${status}`;
        button.addEventListener("click", async () => {
          const reference = status === "paid"
            ? prompt("Enter the external transfer reference:")
            : "";
          if (status === "paid" && !reference) return;
          button.disabled = true;
          try {
            const result = await postJson("/api/finance/payout-status", {
              payout_id: payout.id,
              status,
              reference: reference || "",
            });
            message.textContent = result.message;
            await loadFinance();
          } catch (error) {
            message.textContent = error.message;
            button.disabled = false;
          }
        });
        actions.append(button);
      }
      card.append(description, actions);
      payouts.append(card);
    }
    if (!finance.payouts.length) addEmptyMessage(payouts, "No payout requests.");

    for (const request of queue.requests) {
      const card = document.createElement("article");
      card.className = "application";
      const description = document.createElement("p");
      description.textContent =
        `${request.kind} approval #${request.id} · target #${request.target_id} · ${money(request.amount_paisa)} · initiated by admin #${request.initiator_id}`;
      const actions = document.createElement("div");
      actions.className = "actions";
      for (const status of ["approved", "rejected"]) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = status === "approved" ? "Approve (independent review)" : "Reject";
        button.addEventListener("click", async () => {
          const reason = prompt(`Reason for ${status} (at least 10 characters):`);
          if (!reason) return;
          button.disabled = true;
          try {
            const result = await postJson("/api/financial-approvals/review", {
              approval_id: request.id,
              revision: request.revision,
              status,
              reason,
            });
            message.textContent = result.message;
            await loadFinance();
          } catch (error) {
            message.textContent = error.message;
            button.disabled = false;
          }
        });
        actions.append(button);
      }
      card.append(description, actions);
      approvals.append(card);
    }
    if (!queue.requests.length) addEmptyMessage(approvals, "No independent approvals awaiting review.");
  } catch (error) {
    message.textContent = error.message || "Could not load finance data.";
  }
}

mfaSetup.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!mfaSetup.reportValidity()) return;
  const button = mfaSetup.querySelector("button");
  button.disabled = true;
  try {
    const result = await postJson("/api/admin-mfa/setup", {
      password: new FormData(mfaSetup).get("password"),
    });
    document.getElementById("mfaSecret").textContent = result.secret;
    const authenticatorLink = document.getElementById("authenticatorLink");
    authenticatorLink.href = result.uri;
    mfaEnrollment.hidden = false;
    mfaSetup.hidden = true;
    showMessage(mfaMessage, "Secret generated. Verify an authenticator code to enable MFA.");
  } catch (error) {
    showMessage(mfaMessage, error.message);
    button.disabled = false;
  }
});

document.getElementById("mfaEnable").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  if (!form.reportValidity()) return;
  const button = form.querySelector("button");
  button.disabled = true;
  try {
    const result = await postJson("/api/admin-mfa/enable", {
      password: new FormData(form).get("password"),
      code: new FormData(form).get("code"),
    });
    document.getElementById("recoveryCodes").textContent =
      result.recovery_codes.join("\n");
    document.getElementById("recoveryPanel").hidden = false;
    mfaEnrollment.hidden = true;
    showMessage(mfaMessage, result.message);
  } catch (error) {
    showMessage(mfaMessage, error.message);
    button.disabled = false;
  }
});

document.getElementById("refreshApplications")
  .addEventListener("click", loadApplications);
document.getElementById("refreshProducts").addEventListener("click", loadProducts);
document.getElementById("refreshCategories").addEventListener("click", loadCategories);
document.getElementById("refreshHomepageContent").addEventListener("click", loadWebsiteSettings);
document.getElementById("refreshBanners").addEventListener("click", loadBanners);
document.getElementById("refreshStoreRequests").addEventListener("click", loadStoreRequests);
categoryForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!categoryForm.reportValidity()) return;
  const values = Object.fromEntries(new FormData(categoryForm));
  const categoryId = categoryForm.dataset.categoryId;
  const button = document.getElementById("categorySubmit");
  button.disabled = true;
  try {
    const result = await postJson("/api/admin/categories/save", {
      id: categoryId ? Number(categoryId) : 0,
      name: values.name,
      description: values.description,
      icon: values.icon,
      position: Number(values.position),
      visible: Number(values.visible),
      parent_id: values.parent_id ? Number(values.parent_id) : null,
    });
    categoryMessage.textContent = result.message;
    categoryForm.reset();
    delete categoryForm.dataset.categoryId;
    button.textContent = "Create category";
    document.getElementById("cancelCategoryEdit").hidden = true;
    document.getElementById("categoryPosition").value = "100";
    await loadCategories();
  } catch (error) {
    categoryMessage.textContent = error.message || "Category could not be saved.";
  } finally {
    button.disabled = false;
  }
});
document.getElementById("cancelCategoryEdit").addEventListener("click", () => {
  categoryForm.reset();
  delete categoryForm.dataset.categoryId;
  document.getElementById("categorySubmit").textContent = "Create category";
  document.getElementById("cancelCategoryEdit").hidden = true;
  document.getElementById("categoryPosition").value = "100";
  categoryMessage.textContent = "";
});
websiteSettingsForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!websiteSettingsForm.reportValidity()) return;
  const button = websiteSettingsForm.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    const result = await postJson(
      "/api/admin/website-settings",
      Object.fromEntries(new FormData(websiteSettingsForm)),
    );
    for (const [key, value] of Object.entries(result.settings)) {
      const field = websiteSettingsForm.elements.namedItem(key);
      if (field) field.value = value;
    }
    websiteSettingsMessage.textContent = result.message;
  } catch (error) {
    websiteSettingsMessage.textContent = error.message || "Homepage settings could not be saved.";
  } finally {
    button.disabled = false;
  }
});
bannerForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!bannerForm.reportValidity()) return;
  const values = Object.fromEntries(new FormData(bannerForm));
  const button = document.getElementById("bannerSubmit");
  button.disabled = true;
  try {
    const result = await postJson("/api/admin/banners/save", {
      id: values.id ? Number(values.id) : 0,
      title: values.title,
      description: values.description,
      button_label: values.button_label,
      button_url: values.button_url,
      position: Number(values.position),
      visible: Number(values.visible),
    });
    bannerMessage.textContent = result.message;
    bannerForm.reset();
    document.getElementById("bannerButtonLabel").value = "Shop now";
    document.getElementById("bannerButtonUrl").value = "/products.html";
    document.getElementById("bannerPosition").value = "100";
    button.textContent = "Create banner";
    document.getElementById("cancelBannerEdit").hidden = true;
    await loadBanners();
  } catch (error) {
    bannerMessage.textContent = error.message || "Banner could not be saved.";
  } finally {
    button.disabled = false;
  }
});
document.getElementById("cancelBannerEdit").addEventListener("click", () => {
  bannerForm.reset();
  document.getElementById("bannerButtonLabel").value = "Shop now";
  document.getElementById("bannerButtonUrl").value = "/products.html";
  document.getElementById("bannerPosition").value = "100";
  document.getElementById("bannerSubmit").textContent = "Create banner";
  document.getElementById("cancelBannerEdit").hidden = true;
  bannerMessage.textContent = "";
});
document.getElementById("refreshFinance").addEventListener("click", loadFinance);
document.getElementById("adminAccount").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  if (!form.reportValidity()) return;
  const button = form.querySelector("button");
  button.disabled = true;
  try {
    const result = await postJson("/api/admin/accounts", Object.fromEntries(new FormData(form)));
    showMessage(document.getElementById("adminAccountMessage"), result.message);
    form.reset();
  } catch (error) {
    showMessage(document.getElementById("adminAccountMessage"), error.message);
  } finally {
    button.disabled = false;
  }
});
document.getElementById("signout").addEventListener("click", async () => {
  try {
    const response = await fetch("/api/signout", {
      method: "POST",
      credentials: "same-origin",
    });
    if (!response.ok) throw new Error("Sign out failed");
    location.href = "/admin-login.html";
  } catch (error) {
    applicationMessage.textContent = error.message;
  }
});

loadApplications();
