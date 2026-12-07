"use strict";
(() => {
  const $ = (id) => document.getElementById(id),
    node = (tag, text) => {
      const n = document.createElement(tag);
      n.textContent = text;
      return n;
    };
  let self;
  async function api(path, data) {
    const r = await fetch(path, {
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
  function report(e) {
    $("staff-status").textContent = e.message || e;
  }
  function options(select, selected) {
    select.replaceChildren();
    for (const key of Object.keys(self.roles)) {
      const o = node("option", key);
      o.value = key;
      o.selected = key === selected;
      select.append(o);
    }
  }
  async function members() {
    const d = await api("/api/seller-staff/list");
    $("store-staff-list").replaceChildren();
    for (const row of d.staff) {
      const box = node("article", "");
      box.className = "ui-card";
      box.append(node("h3", row.fullname), node("p", row.email));
      const f = document.createElement("form"),
        name = document.createElement("input"),
        label = node("label", "Full name");
      name.name = "fullname";
      name.required = true;
      name.maxLength = 100;
      name.value = row.fullname;
      label.append(name);
      f.append(label);
      const role = document.createElement("select"),
        rl = node("label", "Staff role");
      role.name = "staff_role";
      options(role, row.staff_role);
      rl.append(role);
      f.append(rl);
      const active = document.createElement("input"),
        al = node("label", "Account active");
      active.type = "checkbox";
      active.checked = !!row.active;
      al.append(active);
      f.append(al);
      const fields = document.createElement("fieldset");
      fields.append(node("legend", "Store permissions"));
      for (const p of self.permissions) {
        const l = node("label", p.replaceAll("_", " ")),
          c = document.createElement("input");
        c.type = "checkbox";
        c.value = p;
        c.name = "permission";
        c.checked = row.permissions.includes(p);
        l.prepend(c);
        fields.append(l);
      }
      f.append(fields);
      const b = node("button", "Save access and revoke sessions");
      f.append(b);
      f.onsubmit = async (e) => {
        e.preventDefault();
        b.disabled = true;
        try {
          const result = await api("/api/seller-staff/update", {
            user_id: row.id,
            revision: row.revision,
            fullname: name.value,
            staff_role: role.value,
            active: active.checked,
            permissions: [...fields.querySelectorAll("input:checked")].map(
              (n) => n.value,
            ),
          });
          report(result.message);
          await members();
        } catch (err) {
          report(err);
          b.disabled = false;
        }
      };
      box.append(f);
      $("store-staff-list").append(box);
    }
    $("store-staff-history").replaceChildren();
    for (const row of d.history)
      $("store-staff-history").append(
        node(
          "p",
          "#" +
            row.id +
            " · " +
            row.action +
            " · User #" +
            row.user_id +
            " · " +
            row.created_at,
        ),
      );
  }
  async function start() {
    try {
      self = await api("/api/seller-staff/self");
      $("staff-title").textContent = self.store?.name + " · Store team";
      $("staff-intro").textContent = self.member
        ? "Your delegated store permissions: " +
          self.member.permissions.join(", ")
        : "Manage separate staff accounts for your store.";
      if (self.member) {
        $("staff-back").href = "/seller-staff.html";
        $("staff-own").hidden = false;
        $("staff-profile").elements.fullname.value = self.user.fullname;
        if (self.media.avatar) {
          $("staff-avatar").src =
            "/uploads/" + encodeURIComponent(self.media.avatar);
          $("staff-avatar").hidden = false;
        }
        if (self.member.must_change_password) {
          report(
            "Change your temporary password in Account Security, then sign in again.",
          );
          return;
        }
        const p = self.member.permissions;
        BongoraOps.staffPermissions = p;
        if (p.includes("products_read")) {
          $("staff-catalogue").hidden = false;
          const d = await api("/api/seller/products");
          for (const product of d.products) {
            const card = node("article", "");
            card.className = "ui-card";
            card.append(
              node("h3", product.name),
              node("p", "Product code: " + (product.product_code || "Not assigned")),
              node(
                "p",
                product.status +
                  " · Stock " +
                  product.stock +
                  " · BDT " +
                  (product.price_paisa / 100).toFixed(2),
              ),
            );
            if (p.includes("products_manage")) {
              const a = node("a", "Edit in Product Studio");
              a.href = "/advanced-product.html?id=" + product.id;
              card.append(a);
            }
            $("staff-products").append(card);
          }
          if (p.includes("products_manage")) {
            for (const [href, label] of [
              ["/advanced-product.html", "Create product"],
              ["/bulk-products.html", "Bulk product import"],
            ]) {
              const a = node("a", label);
              a.href = href;
              $("staff-product-tools").append(a, " · ");
            }
          }
        }
        if (p.includes("orders_read")) {
          $("staff-orders").hidden = false;
          await BongoraOps.orders($("staff-order-list"));
        }
        if (p.includes("support")) $("staff-support").hidden = false;
      } else {
        $("staff-owner").hidden = false;
        options($("staff-create").elements.staff_role, "read_only");
        await members();
      }
    } catch (e) {
      report(e);
    }
  }
  $("staff-create").onsubmit = async (e) => {
    e.preventDefault();
    const b = e.target.querySelector("button");
    b.disabled = true;
    try {
      const d = await api(
        "/api/seller-staff/create",
        Object.fromEntries(new FormData(e.target)),
      );
      report(d.message);
      e.target.reset();
      await members();
    } catch (err) {
      report(err);
    } finally {
      b.disabled = false;
    }
  };
  $("staff-profile").onsubmit = async (e) => {
    e.preventDefault();
    try {
      const data = { fullname: e.target.elements.fullname.value },
        file = e.target.elements.image.files[0];
      if (file) {
        if (file.size > 1000000) throw Error("Use a photo under 1 MB");
        data.image_base64 = await new Promise((resolve, reject) => {
          const r = new FileReader();
          r.onload = () => resolve(String(r.result).split(",")[1]);
          r.onerror = reject;
          r.readAsDataURL(file);
        });
        data.expected_image = self.media.avatar || "";
      }
      const d = await api("/api/seller-staff/profile", data);
      report(d.message);
      location.reload();
    } catch (err) {
      report(err);
    }
  };
  start();
})();
