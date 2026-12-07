"use strict";
(() => {
  const pageSize = 25;
  const filters = document.querySelector("#inquiry-filters");
  const search = filters.elements.q;
  const statusFilter = filters.elements.status;
  const list = document.querySelector("#inquiry-list");
  const detail = document.querySelector("#inquiry-detail");
  const emptyDetail = document.querySelector("#inquiry-detail-empty");
  const statusMessage = document.querySelector("#inquiry-status");
  let page = 1;
  let total = 0;
  let activeId = 0;
  let detailRequest = 0;
  let listRequest = 0;

  const formatDate = (value) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? ""
      : new Intl.DateTimeFormat(document.documentElement.lang || "en", {
          dateStyle: "medium",
          timeStyle: "short",
        }).format(date);
  };

  const api = async (path, options = {}) => {
    const response = await fetch(path, {
      credentials: "same-origin",
      cache: "no-store",
      ...options,
    });
    let data;
    try {
      data = await response.json();
    } catch {
      throw new Error("The server returned an unreadable response.");
    }
    if (!response.ok)
      throw new Error(data.error || "The request could not be completed.");
    return data;
  };

  const textElement = (selector, value) => {
    const element = detail.querySelector(selector);
    element.textContent = value || "";
  };

  const renderEmpty = (message) => {
    list.replaceChildren();
    const item = document.createElement("p");
    item.className = "inquiry-list-empty";
    item.textContent = message;
    list.append(item);
    detail.hidden = true;
    emptyDetail.hidden = false;
  };

  const renderList = (inquiries) => {
    list.replaceChildren();
    if (!inquiries.length) {
      const item = document.createElement("p");
      item.className = "inquiry-list-empty";
      item.textContent = "No inquiries match these filters.";
      list.append(item);
      return;
    }
    for (const inquiry of inquiries) {
      const button = document.createElement("button");
      button.type = "button";
      button.className =
        "conversation-button" + (inquiry.id === activeId ? " active" : "");
      button.setAttribute("aria-pressed", String(inquiry.id === activeId));
      button.dataset.inquiryId = inquiry.id;

      const avatar = document.createElement("span");
      avatar.className = "conversation-avatar";
      avatar.setAttribute("aria-hidden", "true");
      avatar.textContent = (inquiry.customer_name || "?").trim().charAt(0) || "?";

      const copy = document.createElement("span");
      copy.className = "conversation-copy";
      const customer = document.createElement("strong");
      customer.textContent = inquiry.customer_name || "Customer";
      const preview = document.createElement("small");
      preview.textContent =
        inquiry.product_name ||
        inquiry.summary_preview ||
        (inquiry.recipient === "admin" ? "General inquiry" : "Product inquiry");
      copy.append(customer, preview);

      const badge = document.createElement("span");
      badge.className = "inquiry-status-badge";
      badge.dataset.status = inquiry.status;
      badge.textContent = inquiry.status.replace("_", " ");
      button.append(avatar, copy, badge);
      button.addEventListener("click", () => loadDetail(inquiry.id));
      list.append(button);
    }
  };

  const renderDetail = (data) => {
    const inquiry = data.inquiry;
    textElement("[data-inquiry-reference]", "INQUIRY #" + inquiry.id);
    textElement("[data-inquiry-customer]", inquiry.customer_name || "Customer");
    const context = [];
    if (inquiry.product_name) context.push(inquiry.product_name);
    if (inquiry.store_name) context.push(inquiry.store_name);
    textElement(
      "[data-inquiry-context]",
      context.join(" · ") || "General inquiry",
    );
    const orderNote = detail.querySelector("[data-inquiry-order-note]");
    orderNote.hidden = !inquiry.order_context;
    orderNote.textContent = inquiry.order_context
      ? "Order context · " +
        inquiry.order_context
      : "";
    detail.querySelector("#inquiry-status-select").value = inquiry.status;

    const meta = detail.querySelector("[data-inquiry-meta]");
    meta.replaceChildren();
    const created = document.createElement("span");
    created.textContent = "Received " + formatDate(inquiry.created_at);
    const updated = document.createElement("span");
    updated.textContent = "Updated " + formatDate(inquiry.updated_at);
    meta.append(created, updated);
    if (inquiry.product_id) {
      const product = document.createElement("a");
      product.href =
        "/product.html?id=" + encodeURIComponent(inquiry.product_id);
      product.textContent = "View product";
      meta.append(product);
    }
    if (inquiry.store_id && inquiry.recipient !== "admin") {
      const store = document.createElement("a");
      store.href = "/store.html?id=" + encodeURIComponent(inquiry.store_id);
      store.textContent = "View store";
      meta.append(store);
    }
    const conversationLink = detail.querySelector(
      "[data-inquiry-conversation]",
    );
    const canOpenConversation =
      (data.viewer_role === "admin" && inquiry.recipient === "admin") ||
      (data.viewer_role === "seller" && inquiry.recipient === "seller");
    conversationLink.hidden = !canOpenConversation;
    if (canOpenConversation) {
      conversationLink.href =
        "/chat.html?conversation=" +
        encodeURIComponent("chat:" + inquiry.conversation_id);
    }

    const messages = detail.querySelector("#inquiry-messages");
    messages.replaceChildren();
    const bubble = document.createElement("article");
    bubble.className = "message-bubble";
    const author = document.createElement("strong");
    author.textContent = "Chatbot handoff";
    const body = document.createElement("p");
    body.textContent = inquiry.handoff_summary;
    const time = document.createElement("small");
    time.textContent = formatDate(inquiry.created_at);
    bubble.append(author, body, time);
    messages.append(bubble);
    detail.hidden = false;
    emptyDetail.hidden = true;
    messages.scrollTop = messages.scrollHeight;
  };

  const loadDetail = async (id) => {
    activeId = Number(id);
    const requestId = ++detailRequest;
    list.querySelectorAll("[data-inquiry-id]").forEach((button) => {
      const selected = Number(button.dataset.inquiryId) === activeId;
      button.classList.toggle("active", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
    statusMessage.textContent = "Loading inquiry…";
    try {
      const data = await api(
        "/api/experience/inquiries?id=" + encodeURIComponent(activeId),
      );
      if (requestId !== detailRequest) return;
      renderDetail(data);
      statusMessage.textContent = "";
    } catch (error) {
      if (requestId !== detailRequest) return;
      statusMessage.textContent = error.message;
      detail.hidden = true;
      emptyDetail.hidden = false;
    }
  };

  const loadInquiries = async () => {
    const requestId = ++listRequest;
    detailRequest += 1;
    const query = new URLSearchParams({
      page: String(page),
      limit: String(pageSize),
    });
    if (search.value.trim()) query.set("q", search.value.trim());
    if (statusFilter.value) query.set("status", statusFilter.value);
    statusMessage.textContent = "Loading inquiries…";
    try {
      const data = await api("/api/experience/inquiries?" + query.toString());
      if (requestId !== listRequest) return;
      document.querySelector("[data-inquiry-admin-link]").hidden =
        data.viewer_role !== "admin";
      document.querySelector("[data-inquiry-seller-link]").hidden =
        data.viewer_role !== "seller";
      total = data.total;
      document.querySelector("#inquiry-count").textContent =
        total + (total === 1 ? " inquiry" : " inquiries");
      document.querySelector("#inquiry-page").textContent =
        total === 0
          ? "Page 0 of 0"
          : "Page " + page + " of " + Math.ceil(total / pageSize);
      document.querySelector("#inquiry-previous").disabled = page <= 1;
      document.querySelector("#inquiry-next").disabled =
        page * pageSize >= total;
      renderList(data.inquiries);
      statusMessage.textContent = "";
      const selected = data.inquiries.find((inquiry) => inquiry.id === activeId);
      if (selected) await loadDetail(selected.id);
      else if (data.inquiries.length) await loadDetail(data.inquiries[0].id);
      else {
        activeId = 0;
        detail.hidden = true;
        emptyDetail.hidden = false;
      }
    } catch (error) {
      if (requestId !== listRequest) return;
      total = 0;
      document.querySelector("#inquiry-count").textContent = "";
      document.querySelector("#inquiry-page").textContent = "";
      document.querySelector("#inquiry-previous").disabled = true;
      document.querySelector("#inquiry-next").disabled = true;
      renderEmpty(error.message);
      statusMessage.textContent = error.message;
    }
  };

  filters.addEventListener("submit", (event) => {
    event.preventDefault();
    page = 1;
    loadInquiries();
  });
  document.querySelector("#inquiry-previous").addEventListener("click", () => {
    if (page > 1) {
      page -= 1;
      loadInquiries();
    }
  });
  document.querySelector("#inquiry-next").addEventListener("click", () => {
    if (page * pageSize < total) {
      page += 1;
      loadInquiries();
    }
  });
  document
    .querySelector("#inquiry-status-form")
    .addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!activeId) return;
      const button = event.currentTarget.querySelector('button[type="submit"]');
      button.disabled = true;
      statusMessage.textContent = "Saving status…";
      try {
        await api("/api/experience/inquiry-status", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            inquiry_id: activeId,
            status: document.querySelector("#inquiry-status-select").value,
          }),
        });
        await loadInquiries();
        if (activeId) statusMessage.textContent = "Inquiry status updated.";
      } catch (error) {
        statusMessage.textContent = error.message;
      } finally {
        button.disabled = false;
      }
    });

  loadInquiries();
})();
