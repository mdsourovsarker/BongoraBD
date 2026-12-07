"use strict";
(() => {
  const $ = (id) => document.getElementById(id);
  let batch = null;
  window
    .bongoraMe?.()
    .then((d) => {
      if (d.user?.role === "seller_staff")
        document.querySelector('a[href="/seller.html"]').href =
          "/seller-staff.html";
    })
    .catch(() => {});
  async function api(action, data) {
    const r = await fetch("/api/seller/bulk/" + action, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        signal: AbortSignal.timeout(20000),
      }),
      d = await r.json();
    if (!r.ok) throw Error(d.error);
    return d;
  }
  const node = (tag, text) => {
    const n = document.createElement(tag);
    n.textContent = text;
    return n;
  };
  $("bulk-preview").onsubmit = async (e) => {
    e.preventDefault();
    batch = null;
    $("bulk-commit").hidden = true;
    const button = e.target.querySelector("button");
    button.disabled = true;
    try {
      const file = e.target.elements.file.files[0],
        format = file?.name.split(".").at(-1).toLowerCase();
      if (!file || file.size > 1000000 || !["csv", "xlsx"].includes(format))
        throw Error("Choose a CSV or XLSX under 1 MB");
      const file_base64 = await new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result).split(",")[1]);
        r.onerror = reject;
        r.readAsDataURL(file);
      });
      const d = await api("preview", { format, file_base64 });
      batch = d.batch_id;
      $("bulk-status").textContent = d.message;
      $("bulk-results").replaceChildren();
      for (const p of d.products) {
        const box = node("article", "");
        box.className = "ui-card";
        box.append(
          node("h2", p.name),
          node(
            "p",
            p.category +
              " · BDT " +
              (p.price_paisa / 100).toFixed(2) +
              " · Stock " +
              p.stock,
          ),
          node("p", p.description),
          node("p", p.variants.length + " variants"),
        );
        $("bulk-results").append(box);
      }
      $("bulk-commit").hidden = false;
    } catch (err) {
      $("bulk-status").textContent = err.message;
    } finally {
      button.disabled = false;
    }
  };
  $("bulk-commit").onclick = async (e) => {
    if (!batch) return;
    e.target.disabled = true;
    try {
      const d = await api("commit", { batch_id: batch });
      $("bulk-status").textContent = d.message;
      $("bulk-results").replaceChildren();
      for (const [index, id] of d.product_ids.entries()) {
        const code = d.product_codes?.[index] || "Not assigned";
        const a = node("a", "Edit " + code);
        a.href = "/advanced-product.html?id=" + id;
        const p = document.createElement("p");
        p.append(a, node("span", " · Product #" + id));
        $("bulk-results").append(p);
      }
      e.target.hidden = true;
      batch = null;
    } catch (err) {
      $("bulk-status").textContent = err.message;
    } finally {
      e.target.disabled = false;
    }
  };
})();
