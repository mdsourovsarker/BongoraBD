"use strict";
const statusText = document.getElementById("status");
const ticketsList = document.getElementById("tickets");
const form = document.getElementById("newTicket");
let currentUser = null;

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
  if (!response.ok) throw new Error(result.error || "Request failed");
  return result;
}

function node(tag, text, className) {
  const element = document.createElement(tag);
  element.textContent = text;
  if (className) element.className = className;
  return element;
}

async function load() {
  ticketsList.replaceChildren();
  try {
    const data = await api("/api/tickets");
    if (!data.tickets.length) {
      ticketsList.append(node("p", "No requests yet."));
      return;
    }
    for (const ticket of data.tickets) {
      const card = document.createElement("article");
      card.className = "ticket";
      card.append(
        node("h3", `#${ticket.id} · ${ticket.subject}`),
        node(
          "p",
          `${ticket.owner_name} · ${ticket.kind} · ${ticket.status}` +
            (ticket.item_id ? ` · Order item #${ticket.item_id}` : ""),
          "ticket-status",
        ),
      );
      const thread = document.createElement("div");
      thread.className = "thread";
      for (const message of ticket.messages) {
        const entry = document.createElement("div");
        entry.className = "message-entry";
        entry.append(
          node("strong", `${message.fullname} (${message.role})`),
          node("p", message.body),
          node("small", message.created_at),
        );
        thread.append(entry);
      }
      const reply = document.createElement("form");
      reply.className = "reply-form";
      const message = document.createElement("textarea");
      message.name = "body";
      message.maxLength = 4000;
      message.required = true;
      message.setAttribute("aria-label", "Reply");
      const send = node("button", "Send reply");
      send.type = "submit";
      reply.append(message, send);
      reply.addEventListener("submit", async (event) => {
        event.preventDefault();
        send.disabled = true;
        try {
          await api("/api/tickets/reply", {
            ticket_id: ticket.id,
            body: message.value,
          });
          await load();
        } catch (error) {
          statusText.textContent = error.message;
          send.disabled = false;
        }
      });
      card.append(thread, reply);
      if (currentUser?.role === "admin") {
        const actions = document.createElement("div");
        actions.className = "ticket-actions";
        const transitions = {
          open: ticket.kind === "refund"
            ? ["investigating", "rejected"]
            : ["investigating", "resolved", "rejected"],
          investigating: ticket.kind === "refund"
            ? ["approved", "rejected"]
            : ["resolved", "rejected"],
          approved: ["resolved"],
        }[ticket.status] || [];
        for (const next of transitions) {
          const button = node("button", `Mark ${next}`);
          button.type = "button";
          button.addEventListener("click", async () => {
            const reference = ticket.kind === "refund" && next === "resolved"
              ? prompt("Enter the manual refund transfer reference:")
              : "";
            if (ticket.kind === "refund" && next === "resolved" && !reference) return;
            button.disabled = true;
            try {
              await api("/api/tickets/status", {
                ticket_id: ticket.id,
                status: next,
                reference: reference || "",
              });
              await load();
            } catch (error) {
              statusText.textContent = error.message;
              button.disabled = false;
            }
          });
          actions.append(button);
        }
        card.append(actions);
      }
      ticketsList.append(card);
    }
  } catch (error) {
    statusText.textContent = error.message;
    if (error.message.includes("Enable MFA")) {
      ticketsList.append(node("a", "Enable MFA in Admin Control Center"));
      ticketsList.lastChild.href = "/admin-dashboard.html";
    }
  }
}

api("/api/me")
  .then((data) => {
    currentUser = data.user;
    if (!currentUser) {
      location.href = "/signin.html";
      return;
    }
    if (currentUser.role === "admin" || currentUser.role === "employee") {
      form.hidden = true;
    } else if (currentUser.role === "seller") {
      for (const option of form.elements.kind.options) {
        if (option.value !== "support") option.disabled = true;
      }
    }
    load();
  })
  .catch((error) => {
    statusText.textContent = error.message;
  });

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!form.reportValidity()) return;
  const button = form.querySelector("button");
  button.disabled = true;
  try {
    const data = Object.fromEntries(new FormData(form));
    data.item_id = data.item_id ? Number(data.item_id) : null;
    const result = await api("/api/tickets/create", data);
    form.reset();
    statusText.textContent = `${result.message} (#${result.ticket_id})`;
    await load();
  } catch (error) {
    statusText.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

document.getElementById("refresh").addEventListener("click", load);
document.getElementById("signout").addEventListener("click", async () => {
  try {
    const response = await fetch("/api/signout", {
      method: "POST",
      credentials: "same-origin",
    });
    if (!response.ok) throw new Error("Sign out failed");
    location.href = "/";
  } catch (error) {
    statusText.textContent = error.message;
  }
});
