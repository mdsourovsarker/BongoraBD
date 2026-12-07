"use strict";
(() => {
  const { api, esc: E, chip, dialog, confirmAction } = BongoraOps;
  const $ = (id) => document.getElementById(id);
  let me,
    conversations = [],
    active = null,
    polling = false,
    messageVersion = 0,
    older = null;
  const key = (c) => c.channel + ":" + c.id;
  const time = (s) => {
    const d = new Date(s);
    return isNaN(d)
      ? s
      : d.toLocaleString(document.documentElement.lang || "en", {
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        });
  };
  function report(s) {
    $("support-status").textContent = s?.message || s || "";
  }
  function setComposerEnabled(enabled) {
    const form = $("reply-form");
    form.hidden = !enabled;
    for (const control of form.elements) control.disabled = !enabled;
  }
  function paintList() {
    const q = $("inbox-search").value.toLocaleLowerCase();
    $("conversation-list").innerHTML =
      conversations
        .filter((c) =>
          (c.subject + " " + c.owner_name + " " + c.preview)
            .toLocaleLowerCase()
            .includes(q),
        )
        .map(
          (c) =>
            '<button type="button" class="conversation-button ' +
            (c.unread ? "unread " : "") +
            (active && key(c) === key(active) ? "active" : "") +
            '" data-conversation="' +
            key(c) +
            '"><span class="conversation-avatar">' +
            E(c.owner_name?.charAt(0) || "B") +
            '</span><span class="conversation-copy"><strong data-no-translate>' +
            E(c.subject) +
            "</strong><small>" +
            E(c.owner_name) +
            " · " +
            E(c.channel === "ticket" ? c.kind : "Chat") +
            "</small><small>" +
            E(c.preview || "Start the conversation") +
            "</small></span>" +
            (c.unread
              ? '<span class="unread-dot" aria-label="' +
                c.unread +
                ' unread messages">' +
                c.unread +
                "</span>"
              : "") +
            "</button>",
        )
        .join("") || '<p class="empty-state">No conversations yet.</p>';
    const count = conversations.reduce((n, c) => n + c.unread, 0);
    document.querySelectorAll("[data-unread-count]").forEach((n) => {
      n.textContent = count;
      n.hidden = !count;
    });
  }
  async function list() {
    const r = await api("/api/experience/inbox");
    conversations = r.conversations;
    if (active) {
      const update = conversations.find((c) => key(c) === key(active));
      if (update) active = update;
    }
    paintList();
  }
  function bubble(m) {
    return (
      '<article class="message-bubble ' +
      (m.author_id === me.id ? "mine" : "") +
      '"><strong>' +
      E(m.fullname) +
      "</strong><p data-no-translate>" +
      E(m.body) +
      "</p><small>" +
      E(time(m.created_at)) +
      (m.author_id === me.id ? " · Sent" : "") +
      "</small></article>"
    );
  }
  async function messages(olderBefore = null) {
    if (!active) return;
    const selected = key(active),
      gen = ++messageVersion;
    const d = await api(
      "/api/experience/messages?" +
        new URLSearchParams({
          kind: active.channel,
          id: active.id,
          ...(olderBefore ? { before: olderBefore } : {}),
        }),
    );
    if (gen !== messageVersion || !active || selected !== key(active)) return;
    const stream = $("message-stream"),
      near =
        stream.scrollTop + stream.clientHeight >= stream.scrollHeight - 100;
    const signature = JSON.stringify(d.messages.map((m) => [m.id, m.body]));
    if (olderBefore) {
      const previousHeight = stream.scrollHeight;
      stream.querySelector("[data-older]")?.remove();
      stream.insertAdjacentHTML("afterbegin", d.messages.map(bubble).join(""));
      stream.scrollTop = stream.scrollHeight - previousHeight;
    } else if (stream.dataset.signature !== signature) {
      stream.innerHTML =
        d.messages.map(bubble).join("") ||
        '<p class="empty-state">Send the first message.</p>';
      stream.dataset.signature = signature;
      if (near) stream.scrollTop = stream.scrollHeight;
    }
    older = d.older_before;
    if (older && !stream.querySelector("[data-older]")) {
      const b = document.createElement("button");
      b.className = "ui-secondary";
      b.dataset.older = "";
      b.textContent = "Load earlier messages";
      b.onclick = () => messages(older).catch(report);
      stream.prepend(b);
    }
    $("thread-title").removeAttribute("data-i18n");
    $("thread-title").setAttribute("data-no-translate", "");
    $("thread-title").textContent = active.subject;
    $("thread-subtitle").textContent =
      (me.role === "admin" ? active.owner_name + " · " : "") +
      (active.channel === "ticket"
        ? "Ticket #" +
          active.id +
          " · " +
          active.kind +
          (active.item_id ? " · Order item #" + active.item_id : "")
        : "Private conversation") +
      " · " +
      (d.conversation.status || "Open");
    const documents = document.createElement("a");
    documents.textContent = "Private attachments";
    documents.href =
      "/private-documents.html?kind=" +
      encodeURIComponent(active.channel) +
      "&reference_id=" +
      active.id;
    $("thread-subtitle").append(" · ", documents);
    const closed =
      active.channel === "ticket" &&
      ["resolved", "rejected"].includes(d.conversation.status);
    setComposerEnabled(!closed);
    ticketActions(d.conversation);
    if (
      d.messages.length &&
      document.visibilityState === "visible" &&
      (!matchMedia("(max-width:800px)").matches ||
        document.body.classList.contains("inbox-mobile-thread"))
    ) {
      const last = d.messages[d.messages.length - 1].id;
      await api("/api/experience/read", {
        kind: active.channel,
        id: active.id,
        last_id: last,
      });
      active.unread = 0;
      const c = conversations.find((c) => key(c) === selected);
      if (c) c.unread = 0;
      paintList();
    }
  }
  function ticketActions(ticket) {
    $("ticket-actions").replaceChildren();
    if (!active || active.channel !== "ticket" || me.role !== "admin") return;
    const allowed = {
      open:
        ticket.kind === "refund"
          ? ["investigating", "rejected"]
          : ["investigating", "resolved", "rejected"],
      investigating:
        ticket.kind === "refund"
          ? ["approved", "rejected"]
          : ["resolved", "rejected"],
      approved: ["resolved"],
    };
    for (const status of allowed[ticket.status] || []) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "ui-secondary";
      b.textContent =
        status === "resolved" && ticket.kind === "refund"
          ? "Record refund payment"
          : status;
      b.onclick = () =>
        confirmAction(
          "Ticket status: " + status,
          ticket.kind === "refund" && status === "resolved"
            ? '<label class="full-width">External refund reference<input name="reference" minlength="3" maxlength="120" required></label>'
            : '<p class="full-width ui-note">Confirm ' +
                E(status) +
                ". " +
                (ticket.kind === "refund" && status === "approved"
                  ? "Approval posts a refund deduction to the financial ledger."
                  : "") +
                "</p>",
          async (v) => {
            await api("/api/tickets/status", {
              ticket_id: active.id,
              status,
              reference: v.reference || "",
            });
            await list();
            await messages();
          },
        );
      $("ticket-actions").append(b);
    }
  }
  async function select(c, openThread = true) {
    if (openThread) document.body.classList.add("inbox-mobile-thread");
    active = c;
    $("message-stream").dataset.signature = "";
    $("message-stream").innerHTML = "";
    setComposerEnabled(false);
    $("reply-form").elements.body.value = "";
    paintList();
    await messages();
    $("message-stream").scrollTop = $("message-stream").scrollHeight;
  }
  $("conversation-list").onclick = (e) => {
    const b = e.target.closest("[data-conversation]");
    if (b)
      select(
        conversations.find((c) => key(c) === b.dataset.conversation),
      ).catch(report);
  };
  $("inbox-search").oninput = paintList;
  $("reply-form").onsubmit = async (e) => {
    e.preventDefault();
    if (!active) {
      report("Choose a conversation first.");
      return;
    }
    const form = e.target,
      b = form.querySelector("button"),
      body = form.elements.body.value.trim();
    if (!body) return;
    b.disabled = true;
    const current = { ...active };
    try {
      await api(
        current.channel === "ticket" ? "/api/tickets/reply" : "/api/chat/send",
        current.channel === "ticket"
          ? { ticket_id: current.id, body }
          : { conversation_id: current.id, body },
      );
      if (active && key(active) === key(current)) {
        form.reset();
        await messages();
        $("message-stream").scrollTop = $("message-stream").scrollHeight;
      }
      await list();
      report("");
    } catch (e) {
      report(e);
    } finally {
      b.disabled = false;
    }
  };
  async function newTicket() {
    const d = dialog(
      "New support request",
      '<form class="modal-form"><label>Request type<select name="kind"><option value="support">General support</option>' +
        (me.role === "customer"
          ? '<option value="refund">Refund</option><option value="dispute">Order dispute</option>'
          : "") +
        '</select></label><label>Order item ID<input name="item_id" type="number" min="1"></label><label class="full-width">Subject<input name="subject" minlength="5" maxlength="140" required></label><label class="full-width">Message<textarea name="body" minlength="10" maxlength="4000" required></textarea></label><p class="ui-note full-width">Refund requests require a delivered purchase. Item shipping is not refunded in this workflow.</p><p class="ui-note full-width" data-result></p><button class="ui-button full-width" type="submit">Create request</button></form>',
    );
    const q = new URLSearchParams(location.search);
    if (["refund", "dispute"].includes(q.get("kind"))) {
      d.querySelector("[name=kind]").value = q.get("kind");
      d.querySelector("[name=item_id]").value = q.get("item") || "";
    }
    d.querySelector("form").onsubmit = async (e) => {
      e.preventDefault();
      const b = e.target.querySelector("button");
      b.disabled = true;
      try {
        const data = Object.fromEntries(new FormData(e.target));
        data.item_id = data.item_id ? Number(data.item_id) : null;
        await api("/api/tickets/create", data);
        d.close();
        await list();
        if (conversations.length) await select(conversations[0]);
      } catch (e) {
        d.querySelector("[data-result]").textContent = e.message;
        b.disabled = false;
      }
    };
  }
  async function startSeller(id) {
    if (!id) {
      const d = dialog(
        "Message a seller",
        '<label class="modal-form">Seller<select id="choose-seller"></select></label><p class="ui-note" data-result></p><button class="ui-button" id="start-store">Start conversation</button>',
      );
      const stores = (await api("/api/chat/stores")).stores;
      const select = d.querySelector("select");
      for (const s of stores) {
        const o = document.createElement("option");
        o.value = s.id;
        o.textContent = s.name;
        select.append(o);
      }
      d.querySelector("#start-store").onclick = async () => {
        try {
          await startSeller(Number(select.value));
          d.close();
        } catch (e) {
          d.querySelector("[data-result]").textContent = e.message;
        }
      };
      return;
    }
    const result = await api("/api/chat/start", {
      kind: "seller",
      store_id: id,
    });
    await list();
    const c = conversations.find(
      (c) => c.channel === "chat" && c.id === result.conversation_id,
    );
    if (c) await select(c);
  }
  const back = document.createElement("button");
  back.type = "button";
  back.className = "ui-secondary inbox-back";
  back.textContent = "← Conversations";
  back.onclick = () => {
    document.body.classList.remove("inbox-mobile-thread");
    document.querySelector(".conversation-button.active")?.focus();
  };
  document.querySelector(".thread-heading").prepend(back);
  $("new-ticket").onclick = () => newTicket().catch(report);
  $("seller-chat-link").onclick = (e) => {
    e.preventDefault();
    startSeller().catch(report);
  };
  (async () => {
    try {
      me = (await api("/api/me")).user;
      if (!me) throw Error("Please sign in first.");
      $("dashboard-link").href =
        me.role === "customer"
          ? "/orders.html"
          : me.role === "seller_staff"
            ? "/seller-staff.html"
            : me.role === "employee"
              ? "/team.html"
              : "/" + me.role + ".html";
      $("new-ticket").hidden = ["admin", "seller_staff", "employee"].includes(
        me.role,
      );
      $("seller-chat-link").hidden = me.role !== "customer";
      $("finance-link").hidden = [
        "customer",
        "seller_staff",
        "employee",
      ].includes(me.role);
      await list();
      const q = new URLSearchParams(location.search);
      const requested = conversations.find(
        (conversation) => key(conversation) === q.get("conversation"),
      );
      if (requested) await select(requested, false);
      else if (me.role === "customer" && Number(q.get("store")))
        await startSeller(Number(q.get("store")));
      else if (me.role === "customer" && q.get("new") === "seller")
        await startSeller();
      else if (
        me.role === "customer" &&
        ["refund", "dispute"].includes(q.get("kind"))
      )
        await newTicket();
      else if (conversations.length) await select(conversations[0], false);
      setInterval(async () => {
        if (polling || document.visibilityState !== "visible") return;
        polling = true;
        try {
          await list();
          if (
            active &&
            (!matchMedia("(max-width:800px)").matches ||
              document.body.classList.contains("inbox-mobile-thread"))
          )
            await messages();
        } catch (e) {
          report(e);
        } finally {
          polling = false;
        }
      }, 6000);
    } catch (e) {
      report(e);
      $("new-ticket").disabled = true;
      const a = document.createElement("a");
      a.href = "/signin.html";
      a.textContent = " Sign In";
      $("support-status").append(a);
    }
  })();
})();
