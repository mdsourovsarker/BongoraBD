"use strict";
(() => {
  const { api, esc: E, money } = BongoraOps;
  const id = Number(new URLSearchParams(location.search).get("id"));
  let page = 1,
    revision = 0;
  const form = document.querySelector("#store-filter");
  async function load() {
    const rev = ++revision;
    try {
      const d = await api(
        "/api/business/storefront?" +
          new URLSearchParams({
            id,
            page,
            ...Object.fromEntries(new FormData(form)),
          }),
      );
      if (rev !== revision) return;
      document.querySelector("#store-name").textContent = d.store.name;
      document.title = d.store.name + " | BongoraBD";
      document.querySelector("#store-about").textContent = d.store.about;
      document.querySelector("#store-code").textContent =
        "Seller code: " + (d.store.seller_code || "Not assigned");
      document.querySelector("#store-avatar").innerHTML = d.store.avatar
        ? '<img src="/uploads/' +
          encodeURIComponent(d.store.avatar) +
          '" alt="Store logo">'
        : E(d.store.name.charAt(0));
      document.querySelector("#store-cover").innerHTML = d.store.banner
        ? '<img src="/uploads/' +
          encodeURIComponent(d.store.banner) +
          '" alt="Store banner">'
        : "";
      document.querySelector("#store-message").href = "/chat.html?store=" + id;
      document.querySelector("#store-rating").textContent =
        d.reviews.average.toFixed(1) +
        " / 5 · " +
        d.reviews.count +
        " verified reviews";
      if (form.elements.category.options.length === 1)
        for (const c of d.categories) {
          const o = document.createElement("option");
          o.value = c;
          o.textContent = c;
          form.elements.category.append(o);
        }
      document.querySelector("#store-products").innerHTML =
        d.products
          .map(
            (p) =>
              '<article class="product"><button type="button" class="wishlist-heart" data-wishlist-id="' +
              p.id +
              '" aria-label="Save to wishlist" aria-pressed="false"><span data-wishlist-icon aria-hidden="true">♡</span></button><a class="visual" href="/product.html?id=' +
              p.id +
              '">' +
              (p.image_name
                ? '<img src="/uploads/' +
                  encodeURIComponent(p.image_name) +
                  '" alt="' +
                  E(p.name) +
                  '" loading="lazy">'
                : '<span class="noimage">B</span>') +
              '</a><div class="details"><h3><a href="/product.html?id=' +
              p.id +
              '">' +
              E(p.name) +
              '</a></h3><p class="product-code">Product code: ' +
              E(p.product_code || "Not assigned") +
              '</p><strong class="price">' +
              money(p.price_paisa) +
              '</strong><a class="ui-secondary" href="/product.html?id=' +
              p.id +
              '">View product</a></div></article>',
          )
          .join("") || '<p class="empty-state">No matching products.</p>';
      document.querySelector("#store-total").textContent =
        d.total + " approved products";
      document.querySelector("#store-reviews").innerHTML =
        d.reviews.reviews
          .map(
            (r) =>
              '<article class="address-card"><strong>' +
              E(r.fullname) +
              " · " +
              r.rating +
              "/5</strong><p>" +
              E(r.body) +
              "</p></article>",
          )
          .join("") || '<p class="ui-note">No reviews yet.</p>';
      document.querySelector("#store-pager").innerHTML =
        '<button class="ui-secondary" data-page="-1" ' +
        (page === 1 ? "disabled" : "") +
        ">Previous</button><span>" +
        page +
        " / " +
        d.pages +
        '</span><button class="ui-secondary" data-page="1" ' +
        (page >= d.pages ? "disabled" : "") +
        ">Next</button>";
    } catch (e) {
      document.querySelector("#store-note").textContent = e.message;
    }
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    page = 1;
    load();
  };
  document.querySelector("#store-pager").onclick = (e) => {
    const b = e.target.closest("[data-page]");
    if (b) {
      page += Number(b.dataset.page);
      load();
    }
  };
  load();
})();
