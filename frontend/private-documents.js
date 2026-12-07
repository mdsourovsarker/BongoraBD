"use strict";
(() => {
  const $ = (id) => document.getElementById(id),
    q = new URLSearchParams(location.search);
  let page = 1;
  const back = document.querySelector('a[href="/business.html"]');
  if (q.get("kind")) {
    back.href =
      q.get("kind") === "kyc"
        ? "/private-documents.html"
        : "/service-center.html";
    back.textContent =
      q.get("kind") === "kyc" ? "← Verification documents" : "← Support Center";
  }
  const node = (tag, text) => {
    const n = document.createElement(tag);
    n.textContent = text;
    return n;
  };
  async function api(path, data) {
    const r = await fetch("/api/private-files/" + path, {
      credentials: "same-origin",
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
      ...(data
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(data),
          }
        : {}),
    });
    const d = await r.json();
    if (!r.ok) throw Error(d.error);
    return d;
  }
  async function files() {
    const kind = q.get("kind"),
      reference_id = Number(q.get("reference_id"));
    if (!kind || !Number.isSafeInteger(reference_id) || reference_id < 1)
      return;
    $("attachment-controls").hidden = false;
    const d = await api("list?" + new URLSearchParams({ kind, reference_id }));
    $("private-upload").hidden = !d.can_upload;
    $("private-list").replaceChildren();
    for (const row of d.files) {
      const a = node(
        "a",
        "Download private image #" +
          row.id +
          " · " +
          Math.ceil(row.bytes / 1024) +
          " KB",
      );
      a.href = "/api/private-files/download?id=" + row.id;
      const p = document.createElement("p");
      p.append(a);
      if (d.can_upload && row.owner_id === d.user_id) {
        const b = node("button", "Remove attachment");
        b.type = "button";
        b.onclick = async () => {
          b.disabled = true;
          try {
            const r = await api("delete", { file_id: row.id });
            $("document-status").textContent = r.message;
            await files();
          } catch (e) {
            $("document-status").textContent = e.message;
            b.disabled = false;
          }
        };
        p.append(" · ", b);
      }
      $("private-list").append(p);
    }
    if (!d.files.length)
      $("private-list").textContent = "No private attachments yet.";
  }
  async function cases() {
    if (q.get("kind")) return;
    $("case-controls").hidden = false;
    const d = await api("kyc-list?page=" + page);
    $("case-new").hidden = d.owner;
    $("case-list").replaceChildren();
    for (const row of d.cases) {
      const box = node("article", "");
      box.className = "ui-card";
      box.append(
        node("h3", "Case #" + row.id + " · " + row.store_name),
        node("p", row.status + " · " + row.reason),
      );
      const link = node("a", "View / attach private documents");
      link.href = "/private-documents.html?kind=kyc&reference_id=" + row.id;
      box.append(link);
      if (
        (!d.owner && row.status === "draft") ||
        (d.owner && row.status === "pending")
      ) {
        const f = document.createElement("form"),
          reason = document.createElement("textarea");
        reason.required = true;
        reason.minLength = 10;
        reason.maxLength = 500;
        const label = node(
          "label",
          d.owner ? "Review reason" : "Submission reason",
        );
        label.append(reason);
        f.append(label);
        for (const [text, status] of d.owner
          ? [
              ["Approve documents", "approved"],
              ["Reject documents", "rejected"],
            ]
          : [["Submit for review", "pending"]]) {
          const b = node("button", text);
          b.type = "submit";
          b.onclick = () => (f.dataset.next = status);
          f.append(b);
        }
        f.onsubmit = async (e) => {
          e.preventDefault();
          const buttons = f.querySelectorAll("button");
          buttons.forEach((b) => (b.disabled = true));
          try {
            const r = await api(d.owner ? "kyc-review" : "kyc-submit", {
              case_id: row.id,
              revision: row.revision,
              reason: reason.value,
              status: f.dataset.next,
            });
            $("document-status").textContent = r.message;
            await cases();
          } catch (err) {
            $("document-status").textContent = err.message;
            buttons.forEach((b) => (b.disabled = false));
          }
        };
        box.append(f);
      }
      $("case-list").append(box);
    }
    $("case-previous").disabled = d.page <= 1;
    $("case-next").disabled = d.page >= d.pages;
  }
  $("private-upload").onsubmit = async (e) => {
    e.preventDefault();
    const b = e.target.querySelector("button");
    b.disabled = true;
    try {
      const file = e.target.elements.image.files[0];
      if (!file || file.size > 1000000) throw Error("Use an image under 1 MB");
      const image_base64 = await new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result).split(",")[1]);
        r.onerror = reject;
        r.readAsDataURL(file);
      });
      const r = await api("upload", {
        kind: q.get("kind"),
        reference_id: Number(q.get("reference_id")),
        image_base64,
      });
      $("document-status").textContent = r.message;
      e.target.reset();
      await files();
    } catch (err) {
      $("document-status").textContent = err.message;
    } finally {
      b.disabled = false;
    }
  };
  $("case-new").onclick = async () => {
    try {
      const d = await api("kyc-open", {});
      location.assign(
        "/private-documents.html?kind=kyc&reference_id=" + d.case_id,
      );
    } catch (e) {
      $("document-status").textContent = e.message;
    }
  };
  $("case-previous").onclick = () => {
    page = Math.max(1, page - 1);
    run();
  };
  $("case-next").onclick = () => {
    page++;
    run();
  };
  async function run() {
    try {
      await files();
      await cases();
    } catch (e) {
      $("document-status").textContent = e.message;
    }
  }
  run();
})();
