"use strict";
(() => {
  const {
    api,
    esc: E,
    dialog,
    money,
    chip,
    metric,
    confirmAction,
  } = BongoraOps;
  const main = document.querySelector("#profile-content"),
    note = document.querySelector("#notice");
  let model,
    tab = "overview",
    generation = 0;
  document.addEventListener("bongorabd:wishlist", () => {
    if (model)
      load().catch((e) => {
        note.textContent = e.message;
      });
  });
  const txt = (k, f) => window.BongoraI18n?.t(k) || f;
  async function load() {
    model = await api("/api/experience/profile");
    const p = model.profile;
    document.querySelector("#profile-name").textContent = p.fullname;
    document.querySelector("#profile-email").textContent = p.email;
    document.querySelector("#profile-phone").textContent =
      p.phone || txt("addPhone", "Add your phone number");
    const avatar = document.querySelector("#profile-avatar");
    avatar.innerHTML = p.avatar
      ? '<img src="/uploads/' +
        encodeURIComponent(p.avatar) +
        '" alt="Profile picture">'
      : E(p.fullname.trim().charAt(0).toUpperCase());
    const cover = document.querySelector("#profile-cover");
    cover.querySelector("img")?.remove();
    if (p.cover) {
      const im = document.createElement("img");
      im.src = "/uploads/" + encodeURIComponent(p.cover);
      im.alt = "";
      cover.prepend(im);
    }
    await render();
  }
  function block(title, html) {
    return (
      '<section class="ui-card"><h2>' + E(title) + "</h2>" + html + "</section>"
    );
  }
  async function render() {
    const gen = ++generation;
    document.querySelectorAll("[data-tab]").forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === tab);
      b.setAttribute("aria-current", b.dataset.tab === tab ? "page" : "false");
    });
    main.innerHTML =
      '<section class="ui-card">' + txt("loading", "Loading…") + "</section>";
    try {
      if (tab === "overview") {
        main.innerHTML =
          '<div class="stat-grid">' +
          metric(txt("orders", "My Orders"), model.counts.orders) +
          metric(txt("wishlist", "Wishlist"), model.counts.wishlist) +
          "</div>" +
          block(
            txt("welcomeBack", "Welcome back"),
            '<p class="subtext">' +
              txt(
                "profileIntro",
                "Manage your purchases, save new discoveries and keep delivery details ready.",
              ) +
              '</p><div class="profile-quicklinks"><a href="/orders.html"><strong>' +
              txt("trackOrders", "Track orders") +
              "</strong><span>" +
              txt("trackHint", "See delivery updates") +
              '</span></a><a href="/wishlist.html"><strong>' +
              txt("wishlist", "Wishlist") +
              "</strong><span>" +
              txt("wishlistHint", "Your saved discoveries") +
              '</span></a><a href="/service-center.html"><strong>' +
              txt("support", "Support Center") +
              "</strong><span>" +
              txt("supportHint", "Messages and help") +
              '</span></a><a href="/account-security.html"><strong>' +
              txt("security", "Account security") +
              "</strong><span>" +
              txt("securityHint", "Keep your account protected") +
              "</span></a></div>",
          );
      }
      if (tab === "orders") {
        const d = await api("/api/orders");
        if (gen !== generation) return;
        main.innerHTML = block(
          txt("orders", "My Orders"),
          d.orders.length
            ? d.orders
                .map(
                  (o) =>
                    '<article class="ui-card"><div class="inline-actions"><strong>Order #' +
                    o.id +
                    "</strong>" +
                    chip(o.status) +
                    "<span>" +
                    money(o.total_paisa) +
                    "</span></div>" +
                    o.items
                      .map(
                        (i) =>
                          '<p class="ui-note">' +
                          E(i.product_name) +
                          " · " +
                          E(i.variant_label || "Standard") +
                          " × " +
                          i.quantity +
                          " · " +
                          E(i.status) +
                          "</p>",
                      )
                      .join("") +
                    '<div class="inline-actions"><a class="ui-secondary" href="/orders.html?order=' +
                    o.id +
                    '">Track & manage</a><a class="ui-secondary" href="/api/invoice?order_id=' +
                    o.id +
                    '&format=pdf">Invoice</a></div></article>',
                )
                .join("")
            : '<p class="empty-state">No orders yet.</p>',
        );
      }
      if (tab === "wishlist") {
        const d = await api("/api/wishlist");
        if (gen !== generation) return;
        main.innerHTML = block(
          txt("wishlist", "Wishlist"),
          d.products.length
            ? '<p class="ui-note">' +
                txt(
                  "wishlistIntro",
                  "Your saved products. Tap the heart to remove an item.",
                ) +
                '</p><div class="products">' +
                d.products
                  .map(
                    (p) =>
                      '<article class="product"><button type="button" class="wishlist-heart" data-wishlist-id="' +
                      p.id +
                      '" aria-pressed="true" aria-label="Saved to wishlist"><span data-wishlist-icon aria-hidden="true">♥</span></button><a class="visual" href="/product.html?id=' +
                      p.id +
                      '">' +
                      (p.image_name
                        ? '<img src="/uploads/' +
                          encodeURIComponent(p.image_name) +
                          '" alt="' +
                          E(p.name) +
                          '" loading="lazy">'
                        : '<span class="noimage">B</span>') +
                      '</a><div class="details"><a href="/product.html?id=' +
                      p.id +
                      '">' +
                      E(p.name) +
                      "</a><strong>" +
                      money(p.price_paisa) +
                      '</strong><a class="ui-secondary" href="/product.html?id=' +
                      p.id +
                      '">' +
                      txt("viewProduct", "View product") +
                      "</a></div></article>",
                  )
                  .join("") +
                "</div>"
            : '<div class="profile-wishlist-empty"><p>' +
                txt(
                  "emptyWishlist",
                  "No saved products yet. Tap a product heart to save it here.",
                ) +
                '</p><a class="ui-button" href="/products.html">' +
                txt("continueShopping", "Continue shopping") +
                "</a></div>",
        );
      }
      if (tab === "reviews")
        main.innerHTML = block(
          txt("reviews", "Reviews"),
          model.reviews.length
            ? model.reviews
                .map(
                  (r) =>
                    '<article class="address-card"><strong>' +
                    r.rating +
                    "/5 · " +
                    E(r.target_type) +
                    " #" +
                    r.target_id +
                    "</strong><p>" +
                    E(r.body) +
                    "</p><small>" +
                    E(r.created_at.slice(0, 10)) +
                    "</small>" +
                    (r.target_type === "product"
                      ? '<p><a href="/product.html?id=' +
                        r.target_id +
                        '">View product</a></p>'
                      : "") +
                    "</article>",
                )
                .join("")
            : '<p class="empty-state">No reviews yet.</p>',
        );
      if (tab === "addresses") {
        main.innerHTML = block(
          txt("addresses", "Address Book"),
          '<div class="inline-actions"><button class="ui-button" type="button" data-add-address>Add address</button></div><p class="ui-note">Your default address is used to prefill checkout. You can change delivery details before placing an order.</p><div class="address-grid">' +
            model.addresses
              .map(
                (a) =>
                  '<article class="address-card ' +
                  (a.is_default ? "default" : "") +
                  '"><strong>' +
                  E(a.label) +
                  "</strong> " +
                  (a.is_default ? chip("default") : "") +
                  "<p>" +
                  E(a.recipient) +
                  "<br>" +
                  E(a.phone) +
                  "<br>" +
                  E(a.address) +
                  "<br>" +
                  E(a.zone === "dhaka" ? "Inside Dhaka" : "Outside Dhaka") +
                  '</p><div class="inline-actions"><button class="ui-secondary" data-edit-address="' +
                  a.id +
                  '" type="button">Edit</button><button class="ui-secondary ui-danger" data-delete-address="' +
                  a.id +
                  '" type="button">Delete</button></div></article>',
              )
              .join("") +
            "</div>" +
            (model.profile.delivery_address
              ? '<p class="ui-note">Current checkout address: ' +
                E(model.profile.delivery_address) +
                "</p>"
              : ""),
        );
        main.querySelector("[data-add-address]").onclick = () => address();
        main
          .querySelectorAll("[data-edit-address]")
          .forEach(
            (b) =>
              (b.onclick = () =>
                address(
                  model.addresses.find(
                    (a) => a.id === Number(b.dataset.editAddress),
                  ),
                )),
          );
        main.querySelectorAll("[data-delete-address]").forEach(
          (b) =>
            (b.onclick = () =>
              confirmAction(
                "Delete this address?",
                '<p class="full-width ui-note">This removes only the address-book entry. Existing orders keep their delivery information.</p>',
                async () => {
                  await api("/api/experience/address-delete", {
                    id: Number(b.dataset.deleteAddress),
                  });
                  await load();
                },
              )),
        );
      }
      if (tab === "settings")
        main.innerHTML = block(
          txt("settings", "Settings"),
          '<div class="profile-quicklinks"><a href="/account-security.html"><strong>Change password</strong><span>Verify your current password</span></a><a href="/info.html?topic=privacy"><strong>Privacy & data</strong><span>Learn about account data</span></a></div><p class="ui-note">Use the language selector in the navigation to choose English, বাংলা, हिन्दी or العربية.</p>',
        );
    } catch (e) {
      if (gen === generation)
        main.innerHTML = block("Unable to load", E(e.message));
    }
  }
  function edit() {
    const p = model.profile;
    const d = dialog(
      txt("editProfile", "Edit profile"),
      '<form class="modal-form"><label>Full name<input name="fullname" minlength="2" maxlength="100" required value="' +
        E(p.fullname) +
        '"></label><label>Phone<input name="phone" type="tel" pattern="\\+?[0-9]{10,15}" value="' +
        E(p.phone || "") +
        '"></label><label class="full-width">Default delivery address<textarea name="delivery_address" maxlength="400">' +
        E(p.delivery_address || "") +
        '</textarea></label><label>Delivery area<select name="delivery_zone"><option value="dhaka">Inside Dhaka</option><option value="outside">Outside Dhaka</option></select></label><p class="ui-note full-width" data-result></p><button type="submit" class="ui-button full-width">Save profile</button></form>',
    );
    d.querySelector("[name=delivery_zone]").value =
      p.delivery_zone || "outside";
    d.querySelector("form").onsubmit = async (e) => {
      e.preventDefault();
      const b = e.target.querySelector("button");
      b.disabled = true;
      try {
        await api(
          "/api/customer/profile",
          Object.fromEntries(new FormData(e.target)),
        );
        d.close();
        await load();
      } catch (err) {
        d.querySelector("[data-result]").textContent = err.message;
        b.disabled = false;
      }
    };
  }
  function address(a) {
    const d = dialog(
      a ? "Edit address" : "New address",
      '<form class="modal-form"><label>Label<input name="label" maxlength="40" placeholder="Home or work" required value="' +
        E(a?.label || "") +
        '"></label><label>Recipient<input name="recipient" minlength="2" maxlength="100" required value="' +
        E(a?.recipient || model.profile.fullname) +
        '"></label><label>Phone<input type="tel" name="phone" pattern="\\+?[0-9]{10,15}" required value="' +
        E(a?.phone || model.profile.phone || "") +
        '"></label><label>Delivery area<select name="zone"><option value="dhaka">Inside Dhaka</option><option value="outside">Outside Dhaka</option></select></label><label class="full-width">Address<textarea name="address" minlength="10" maxlength="400" required>' +
        E(a?.address || "") +
        '</textarea></label><label class="full-width"><span><input type="checkbox" name="is_default" ' +
        (a?.is_default ? "checked" : "") +
        '> Use as default delivery address</span></label><p class="ui-note full-width" data-result></p><button class="ui-button full-width" type="submit">Save address</button></form>',
    );
    d.querySelector("[name=zone]").value = a?.zone || "outside";
    d.querySelector("form").onsubmit = async (e) => {
      e.preventDefault();
      const b = e.target.querySelector("[type=submit]");
      b.disabled = true;
      try {
        const v = Object.fromEntries(new FormData(e.target));
        v.is_default = e.target.elements.is_default.checked;
        if (a) v.id = a.id;
        await api("/api/experience/address", v);
        d.close();
        await load();
      } catch (err) {
        d.querySelector("[data-result]").textContent = err.message;
        b.disabled = false;
      }
    };
  }
  document.querySelectorAll("[data-tab]").forEach(
    (b) =>
      (b.onclick = () => {
        tab = b.dataset.tab;
        render();
      }),
  );
  document.querySelector("#edit-profile").onclick = edit;
  document.querySelectorAll("[data-upload]").forEach(
    (b) =>
      (b.onclick = () => {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = "image/jpeg,image/png,image/webp";
        input.onchange = async () => {
          const f = input.files[0];
          if (!f) return;
          if (f.size > 1000000) {
            note.textContent = "Choose a PNG, JPEG or WebP smaller than 1 MB.";
            return;
          }
          b.disabled = true;
          try {
            const encoded = await new Promise((resolve, reject) => {
              const r = new FileReader();
              r.onload = () => resolve(String(r.result).split(",")[1]);
              r.onerror = reject;
              r.readAsDataURL(f);
            });
            await api("/api/experience/media", {
              kind: b.dataset.upload,
              expected_image: model.profile[b.dataset.upload] || "",
              image_base64: encoded,
            });
            await load();
            note.textContent = "Profile image updated.";
          } catch (e) {
            note.textContent = e.message;
          } finally {
            b.disabled = false;
          }
        };
        input.click();
      }),
  );
  document.addEventListener("bongorabd:language", () => {
    if (model) render();
  });
  load().catch((e) => {
    note.innerHTML = E(e.message) + ' <a href="/signin.html">Sign In</a>';
    document.querySelector("#edit-profile").disabled = true;
  });
})();
