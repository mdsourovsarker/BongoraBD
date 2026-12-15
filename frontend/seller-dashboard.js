"use strict";
const statusText = document.getElementById("status");
const ordersList = document.getElementById("orders");
const metrics = document.getElementById("metrics");
const payoutList = document.getElementById("payoutList");
const payoutMessage = document.getElementById("payoutMessage");
const productForm = document.getElementById("productForm");
const productMessage = document.getElementById("productMessage");
const productList = document.getElementById("productList");
const storeChangeForm = document.getElementById("storeChangeForm");
const storeChangeMessage = document.getElementById("storeChangeMessage");
const storeChangeList = document.getElementById("storeChangeList");

function money(paisa) {
  return `৳${(Number(paisa || 0) / 100).toLocaleString("en-BD", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

async function api(path, data) {
  const response = await fetch(path, {
    credentials: "same-origin",
    cache: "no-store",
    ...(data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : {}),
  });
  const result = await response.json();
  if (response.status === 401) {
    location.href = "/seller-signin.html";
    throw new Error("Sign in required");
  }
  if (!response.ok) throw new Error(result.error || "Request failed");
  return result;
}

function metric(label, value) {
  const card = document.createElement("div");
  card.className = "metric";
  const title = document.createElement("span");
  title.textContent = label;
  const amount = document.createElement("strong");
  amount.textContent = value;
  card.append(title, amount);
  return card;
}

function variantRow(productId, variant, rows, afterDelete) {
  const row = document.createElement("div");
  row.className = "variant-row";
  const fields = [
    ["SKU", "sku", variant?.sku || "", "text"],
    ["Size", "size", variant?.size || "", "text"],
    ["Color", "color", variant?.color || "", "text"],
    ["Model", "model", variant?.model || "", "text"],
    ["Price (BDT)", "price", variant?.price_paisa
      ? (variant.price_paisa / 100).toFixed(2)
      : "", "number"],
    ["Stock", "stock", variant?.stock ?? 0, "number"],
  ];
  for (const [labelText, key, value, type] of fields) {
    const field = document.createElement("div");
    field.className = "field";
    const label = document.createElement("label");
    const input = document.createElement("input");
    input.id = `variant-${crypto.randomUUID()}`;
    label.htmlFor = input.id;
    label.textContent = labelText;
    input.type = type;
    input.dataset.variantField = key;
    input.value = String(value);
    if (key === "sku") {
      input.maxLength = 40;
      input.required = true;
    } else if (["size", "color", "model"].includes(key)) {
      input.maxLength = 60;
    } else if (key === "price") {
      input.min = "0.01";
      input.max = "100000000";
      input.step = "0.01";
      input.required = true;
    } else {
      input.min = "0";
      input.max = "1000000";
      input.step = "1";
      input.required = true;
    }
    field.append(label, input);
    row.append(field);
  }
  const remove = document.createElement("button");
  remove.type = "button";
  remove.textContent = variant?.id ? "Deactivate variant" : "Remove new row";
  remove.addEventListener("click", async () => {
    if (variant?.id) {
      if (!confirm("Deactivate this variant? Existing order history is retained.")) return;
      remove.disabled = true;
      try {
        const result = await api("/api/seller/product-variants", {
          product_id: productId,
          action: "delete",
          variant_id: variant.id,
        });
        productMessage.textContent = result.message;
        await afterDelete();
      } catch (error) {
        productMessage.textContent = error.message || "Variant could not be removed.";
        remove.disabled = false;
      }
    } else {
      row.remove();
    }
  });
  row.append(remove);
  rows.append(row);
  return row;
}

async function showVariantEditor(product, host) {
  host.replaceChildren();
  const loading = document.createElement("p");
  loading.textContent = "Loading variants…";
  host.append(loading);
  try {
    const data = await api(`/api/seller/product-options?id=${product.id}`);
    host.replaceChildren();
    const rows = document.createElement("div");
    rows.className = "variant-rows";
    for (const variant of data.variants) {
      variantRow(product.id, variant, rows, () => load());
    }
    if (!data.variants.length) {
      variantRow(product.id, null, rows, () => load());
    }
    const actions = document.createElement("div");
    actions.className = "actions";
    const add = document.createElement("button");
    add.type = "button";
    add.textContent = "Add variant";
    add.addEventListener("click", () => {
      if (rows.children.length >= 30) {
        productMessage.textContent = "A product can have at most 30 active variants.";
        return;
      }
      variantRow(product.id, null, rows, () => load());
    });
    const save = document.createElement("button");
    save.type = "button";
    save.className = "primary-action";
    save.textContent = "Save variants for review";
    save.addEventListener("click", async () => {
      const inputs = [...rows.querySelectorAll("input")];
      if (inputs.some((input) => !input.reportValidity())) return;
      const variants = [...rows.querySelectorAll(".variant-row")].map((row) => {
        const value = (key) => row.querySelector(`[data-variant-field="${key}"]`).value.trim();
        const priceMatch = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(value("price"));
        if (!priceMatch) {
          productMessage.textContent = "Enter a variant price with at most two decimals.";
          return null;
        }
        return {
          sku: value("sku"),
          size: value("size"),
          color: value("color"),
          model: value("model"),
          price_paisa: Number(priceMatch[1]) * 100 +
            Number((priceMatch[2] || "").padEnd(2, "0")),
          stock: Number(value("stock")),
        };
      });
      if (variants.includes(null)) return;
      if (!variants.length) {
        productMessage.textContent = "Deactivate existing variants individually before saving none.";
        return;
      }
      save.disabled = true;
      try {
        const result = await api("/api/seller/product-variants", {
          product_id: product.id,
          variants,
        });
        productMessage.textContent = result.message;
        await load();
      } catch (error) {
        productMessage.textContent = error.message || "Variants could not be saved.";
        save.disabled = false;
      }
    });
    actions.append(add, save);
    host.append(rows, actions);
  } catch (error) {
    host.textContent = error.message || "Could not load product variants.";
  }
}

async function loadProducts() {
  const [data, categoryData] = await Promise.all([
    api("/api/seller/products"),
    fetch("/api/categories", { credentials: "same-origin", cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Could not load categories");
        return result;
      }),
  ]);
  const categorySelect = document.getElementById("productCategory");
  if (categorySelect.options.length <= 1) {
    categorySelect.replaceChildren(new Option("Choose a category", ""));
    for (const category of categoryData.categories) {
      categorySelect.add(new Option(category.name, category.name));
    }
  }
  productList.replaceChildren();
  for (const product of data.products) {
    const card = document.createElement("article");
    card.className = "order";
    const heading = document.createElement("h3");
    heading.textContent = product.name;
    const details = document.createElement("p");
    details.textContent = [
      `${product.category}${product.brand ? ` · ${product.brand}` : ""}`,
      `${money(product.price_paisa)} · stock ${product.stock} · ${product.status}`,
      product.short_description || product.description,
      `Submitted: ${product.created_at}`,
      product.rejection_reason ? `Admin feedback: ${product.rejection_reason}` : "",
    ].join("\n");
    const actions = document.createElement("div");
    actions.className = "actions";
    const edit = document.createElement("button");
    edit.type = "button";
    edit.textContent = "Edit product";
    edit.addEventListener("click", () => {
      productForm.dataset.productId = String(product.id);
      document.getElementById("productName").value = product.name;
      document.getElementById("productCategory").value = product.category;
      document.getElementById("productPrice").value = (product.price_paisa / 100).toFixed(2);
      document.getElementById("productStock").value = String(product.stock);
      document.getElementById("productBrand").value = product.brand || "";
      document.getElementById("productShortDescription").value =
        product.short_description || "";
      document.getElementById("productDescription").value = product.description;
      document.getElementById("productSubmit").textContent = "Save changes for review";
      document.getElementById("cancelProductEdit").hidden = false;
      productMessage.textContent = "Editing this product will send it for admin review again.";
      productForm.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Remove from listing";
    remove.addEventListener("click", async () => {
      if (!confirm("Remove this product from the public listing?")) return;
      remove.disabled = true;
      try {
        const result = await api("/api/seller/product-delete", {
          product_id: product.id,
        });
        productMessage.textContent = result.message;
        await load();
      } catch (error) {
        productMessage.textContent = error.message || "Product could not be removed.";
        remove.disabled = false;
      }
    });
    const manageVariants = document.createElement("button");
    manageVariants.type = "button";
    manageVariants.textContent = "Manage variants";
    const editor = document.createElement("div");
    editor.className = "variant-editor";
    editor.hidden = true;
    manageVariants.addEventListener("click", async () => {
      editor.hidden = !editor.hidden;
      if (!editor.hidden) {
        manageVariants.disabled = true;
        await showVariantEditor(product, editor);
        manageVariants.disabled = false;
      }
    });
    actions.append(edit, remove, manageVariants);
    card.append(heading, details, actions, editor);
    productList.append(card);
  }
  if (!data.products.length) {
    const empty = document.createElement("p");
    empty.textContent = "No products submitted yet.";
    productList.append(empty);
  }
}

async function loadStoreSettings() {
  storeChangeList.replaceChildren();
  storeChangeMessage.textContent = "Loading store profile…";
  try {
    const [storeData, categoryData, changeData] = await Promise.all([
      api("/api/seller/store"),
      api("/api/seller/categories"),
      api("/api/store-changes"),
    ]);
    const store = storeData.store;
    document.getElementById("storeChangeName").value = store.name;
    document.getElementById("storeChangeAbout").value = store.about;
    const categorySelect = document.getElementById("storeChangeCategory");
    categorySelect.replaceChildren();
    for (const name of new Set([
      store.category,
      ...categoryData.categories.map((category) => category.name),
    ])) {
      categorySelect.add(new Option(name, name));
    }
    categorySelect.value = store.category;
    const pending = storeData.pending_request;
    document.getElementById("storeChangeSubmit").disabled = Boolean(pending);
    if (pending) {
      const notice = document.createElement("p");
      notice.textContent = `Request #${pending.id} is pending review.`;
      const withdraw = document.createElement("button");
      withdraw.type = "button";
      withdraw.textContent = "Withdraw pending request";
      withdraw.addEventListener("click", async () => {
        withdraw.disabled = true;
        try {
          await api("/api/store-changes/withdraw", { request_id: pending.id });
          await loadStoreSettings();
        } catch (error) {
          storeChangeMessage.textContent = error.message || "Request could not be withdrawn.";
          withdraw.disabled = false;
        }
      });
      storeChangeList.append(notice, withdraw);
    }
    for (const change of changeData.requests) {
      const card = document.createElement("article");
      card.className = "order";
      const heading = document.createElement("h3");
      heading.textContent = `Request #${change.id} · ${change.status}`;
      const details = document.createElement("p");
      const proposed = JSON.parse(change.proposed_json);
      details.textContent = [
        `Submitted: ${change.created_at}`,
        `Requested name: ${proposed.name}`,
        `Requested category: ${proposed.category}`,
        `Reason: ${change.reason}`,
        change.review_note ? `Review: ${change.review_note}` : "",
      ].filter(Boolean).join("\n");
      card.append(heading, details);
      storeChangeList.append(card);
    }
    if (!changeData.requests.length) {
      const empty = document.createElement("p");
      empty.textContent = "No store change requests yet.";
      storeChangeList.append(empty);
    }
    storeChangeMessage.textContent = "Current approved store details are shown in the form.";
  } catch (error) {
    storeChangeMessage.textContent = error.message || "Could not load store profile.";
  }
}

async function load() {
  ordersList.replaceChildren();
  metrics.replaceChildren();
  payoutList.replaceChildren();
  productList.replaceChildren();
  statusText.textContent = "Loading orders…";
  try {
    const [dashboard, orderData, finance] = await Promise.all([
      api("/api/seller/dashboard"),
      api("/api/seller/orders"),
      api("/api/finance"),
    ]);
    await loadProducts();
    await loadStoreSettings();
    document.getElementById("storeName").textContent = dashboard.store.name;
    metrics.append(
      metric("Orders", dashboard.orders),
      metric("Items needing action", dashboard.pending_items),
      metric("Shipped items", dashboard.shipped_items),
      metric("Delivered items", dashboard.delivered_items),
      metric("Pending COD collection", money(dashboard.pending_cod_paisa)),
      metric("Available balance", money(dashboard.balance.available_paisa)),
    );
    for (const payout of finance.payouts) {
      const card = document.createElement("article");
      card.className = "order";
      const details = document.createElement("p");
      details.textContent =
        `Payout #${payout.id} · ${money(payout.amount_paisa)} · ${payout.status}${payout.reference ? ` · Reference: ${payout.reference}` : ""}`;
      card.append(details);
      payoutList.append(card);
    }
    if (!finance.payouts.length) {
      const empty = document.createElement("p");
      empty.textContent = "No payout requests yet.";
      payoutList.append(empty);
    }
    if (!orderData.orders.length) {
      statusText.textContent = "No orders yet.";
      return;
    }
    statusText.textContent = `${orderData.orders.length} order item(s)`;
    for (const order of orderData.orders) {
      const card = document.createElement("article");
      card.className = "order";
      const title = document.createElement("h3");
      title.textContent = `Order #${order.order_id} · ${order.product_name}`;
      const details = document.createElement("p");
      details.textContent = [
        `Item #${order.item_id} · ${order.variant_label || "Standard"} × ${order.quantity}`,
        `Status: ${order.status} · Total: ${money(order.line_total_paisa)} · Payment: ${order.payment_method.toUpperCase()}`,
        `Customer: ${order.customer_name} · ${order.phone}`,
        `Delivery: ${order.delivery_address} (${order.delivery_zone})`,
        `Courier: ${order.courier_name || "Not entered"} · Tracking: ${order.tracking_number || "Not entered"}`,
      ].join("\n");
      card.append(title, details);
      const actions = document.createElement("div");
      actions.className = "actions";
      const next = {
        placed: ["processing", "cancelled"],
        processing: ["shipped", "cancelled"],
        shipped: ["delivered"],
      }[order.status] || [];
      for (const state of next) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = state === "cancelled" ? "Cancel item" : `Mark ${state}`;
        if (state !== "cancelled") button.className = "primary-action";
        button.addEventListener("click", async () => {
          button.disabled = true;
          try {
            await api("/api/orders/item-status", {
              item_id: order.item_id,
              status: state,
            });
            await load();
          } catch (error) {
            statusText.textContent = error.message;
            button.disabled = false;
          }
        });
        actions.append(button);
      }
      if (["shipped", "delivered"].includes(order.status)) {
        const form = document.createElement("form");
        form.className = "tracking-form";
        const courier = document.createElement("input");
        courier.name = "courier_name";
        courier.maxLength = 100;
        courier.placeholder = "Courier name";
        courier.value = order.courier_name || "";
        courier.required = Boolean(order.tracking_number);
        courier.setAttribute("aria-label", "Courier name");
        const tracking = document.createElement("input");
        tracking.name = "tracking_number";
        tracking.maxLength = 100;
        tracking.placeholder = "Tracking number";
        tracking.value = order.tracking_number || "";
        tracking.setAttribute("aria-label", "Tracking number");
        const save = document.createElement("button");
        save.type = "submit";
        save.textContent = "Save manual tracking";
        form.append(courier, tracking, save);
        form.addEventListener("submit", async (event) => {
          event.preventDefault();
          save.disabled = true;
          try {
            await api("/api/orders/tracking", {
              item_id: order.item_id,
              courier_name: courier.value,
              tracking_number: tracking.value,
            });
            await load();
          } catch (error) {
            statusText.textContent = error.message;
            save.disabled = false;
          }
        });
        card.append(form);
      }
      card.append(actions);
      ordersList.append(card);
    }
  } catch (error) {
    statusText.textContent = error.message || "Could not load seller data.";
  }
}

document.getElementById("refresh").addEventListener("click", load);
storeChangeForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!storeChangeForm.reportValidity()) return;
  const button = document.getElementById("storeChangeSubmit");
  button.disabled = true;
  try {
    const result = await api(
      "/api/seller/store",
      Object.fromEntries(new FormData(storeChangeForm)),
    );
    document.getElementById("storeChangeReason").value = "";
    await loadStoreSettings();
    storeChangeMessage.textContent = result.message;
  } catch (error) {
    storeChangeMessage.textContent = error.message || "Store change request failed.";
    button.disabled = false;
  }
});
productForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!productForm.reportValidity()) return;
  const values = Object.fromEntries(new FormData(productForm));
  const priceText = String(values.price);
  const match = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(priceText);
  const stock = Number(values.stock);
  if (!match) {
    productMessage.textContent = "Enter a product price with at most two decimal places.";
    return;
  }
  const pricePaisa = Number(match[1]) * 100 + Number((match[2] || "").padEnd(2, "0"));
  if (!Number.isSafeInteger(pricePaisa) || pricePaisa <= 0 || !Number.isSafeInteger(stock)) {
    productMessage.textContent = "Enter a valid product price and stock quantity.";
    return;
  }
  const button = productForm.querySelector("button");
  button.disabled = true;
  try {
    const productId = productForm.dataset.productId;
    const result = await api(
      productId ? "/api/seller/product-update" : "/api/seller/product-create",
      {
      ...(productId ? { product_id: Number(productId) } : {}),
      name: values.name,
      category: values.category,
      description: values.description,
      short_description: values.short_description,
      brand: values.brand,
      price_paisa: pricePaisa,
      stock,
      },
    );
    productMessage.textContent = result.message;
    productForm.reset();
    delete productForm.dataset.productId;
    document.getElementById("productSubmit").textContent = "Submit product for review";
    document.getElementById("cancelProductEdit").hidden = true;
    await load();
  } catch (error) {
    productMessage.textContent = error.message || "Product could not be submitted.";
  } finally {
    button.disabled = false;
  }
});
document.getElementById("cancelProductEdit").addEventListener("click", () => {
  productForm.reset();
  delete productForm.dataset.productId;
  document.getElementById("productSubmit").textContent = "Submit product for review";
  document.getElementById("cancelProductEdit").hidden = true;
  productMessage.textContent = "";
});
document.getElementById("payoutForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  if (!form.reportValidity()) return;
  const amountText = new FormData(form).get("amount");
  const match = typeof amountText === "string"
    ? /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(amountText)
    : null;
  if (!match) {
    payoutMessage.textContent = "Enter a valid amount with at most two decimal places.";
    return;
  }
  const amountPaisa =
    Number(match[1]) * 100 + Number((match[2] || "").padEnd(2, "0"));
  if (!Number.isSafeInteger(amountPaisa) || amountPaisa <= 0) {
    payoutMessage.textContent = "Enter a valid payout amount.";
    return;
  }
  const button = form.querySelector("button");
  button.disabled = true;
  try {
    const result = await api("/api/finance/payout-request", {
      amount_paisa: amountPaisa,
      request_key: crypto.randomUUID(),
    });
    payoutMessage.textContent = result.message;
    form.reset();
    await load();
  } catch (error) {
    payoutMessage.textContent = error.message || "Payout request could not be recorded.";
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
    location.href = "/seller-signin.html";
  } catch (error) {
    statusText.textContent = error.message;
  }
});
load();
