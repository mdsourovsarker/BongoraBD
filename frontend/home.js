"use strict";
const grid = document.getElementById("productGrid");
const cats = document.getElementById("categoryGrid");
const subtitle = document.getElementById("productSubtitle");
const toast = document.getElementById("toast");
const featuredSection = document.getElementById("flash-sale");
const bestSellersSection = document.getElementById("best-sellers");
const testimonialsSection = document.getElementById("testimonials");
const recommendationsSection = document.getElementById("products");
const featuredCards = Array.from(
  document.querySelectorAll("#flash-sale article.product"),
);
const featuredIds = new Set(
  featuredSection.dataset.homeEnabled === "false"
    ? []
    : featuredCards.map((card) => card.dataset.productId),
);
let activeCategory = "",
  query = "",
  timer;
const products = Array.from(grid.querySelectorAll("article.product"));
let categoryTree = {};
try {
  categoryTree = JSON.parse(
    document.getElementById("categoryTreeData")?.textContent || "{}",
  );
} catch {}
const family = (category) => [category, ...(categoryTree[category] || [])];
const categoryNames = Object.keys(categoryTree);
const normalized = (x) =>
  String(x || "")
    .trim()
    .toLocaleLowerCase();
const relatedSection = document.getElementById("categoryRelated");
const relatedGrid = document.getElementById("relatedProductGrid");
function notify(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(timer);
  timer = setTimeout(() => toast.classList.remove("show"), 2600);
}
function filter() {
  const matching = activeCategory ? family(activeCategory).map(normalized) : [];
  let shown = 0;
  const filtering = Boolean(activeCategory || query);
  for (const card of products) {
    const matches =
      (!activeCategory ||
        matching.includes(normalized(card.dataset.category))) &&
      (!query || card.dataset.search.includes(query));
    const visible =
      matches && (filtering || !featuredIds.has(card.dataset.productId));
    card.hidden = !visible;
    if (visible) shown++;
  }
  featuredSection.hidden =
    featuredSection.dataset.homeEnabled === "false" ||
    !featuredCards.length ||
    filtering;
  if (bestSellersSection) bestSellersSection.hidden = filtering;
  if (testimonialsSection) testimonialsSection.hidden = filtering;
  recommendationsSection.hidden = filtering
    ? false
    : recommendationsSection.dataset.homeEnabled === "false" || shown === 0;
  subtitle.textContent = activeCategory
    ? activeCategory + " · " + shown + "টি পণ্য"
    : query
      ? shown + "টি পণ্য পাওয়া গেছে"
      : "Admin অনুমোদিত নতুন পণ্য";
  const empty = document.getElementById("homeEmpty");
  if (empty) empty.hidden = !filtering || shown !== 0;
  if (relatedSection && relatedGrid) {
    relatedGrid.replaceChildren();
    relatedSection.hidden = true;
    if (activeCategory) {
      const parent = categoryNames.find((name) =>
        (categoryTree[name] || []).some(
          (c) => normalized(c) === normalized(activeCategory),
        ),
      );
      const siblingNames = parent
        ? (categoryTree[parent] || []).filter(
            (c) => normalized(c) !== normalized(activeCategory),
          )
        : [];
      const related = new Set(
        [...(parent ? [parent] : []), ...siblingNames].map(normalized),
      );
      const items = products
        .filter(
          (card) =>
            related.has(normalized(card.dataset.category)) &&
            !matching.includes(normalized(card.dataset.category)),
        )
        .slice(0, 8);
      for (const card of items) {
        const clone = card.cloneNode(true);
        clone.hidden = false;
        relatedGrid.append(clone);
      }
      relatedSection.hidden = items.length === 0;
    }
  }
}
for (const button of cats.querySelectorAll("[data-cat]")) {
  button.setAttribute("aria-pressed", "false");
  button.addEventListener("click", () => {
    activeCategory =
      activeCategory === button.dataset.cat ? "" : button.dataset.cat;
    for (const el of cats.querySelectorAll("[data-cat]")) {
      const selected = el.dataset.cat === activeCategory;
      el.classList.toggle("active", selected);
      el.setAttribute("aria-pressed", String(selected));
    }
    filter();
    document.getElementById("products").scrollIntoView({ behavior: "smooth" });
  });
}
function reset() {
  activeCategory = "";
  query = "";
  document.getElementById("searchInput").value = "";
  for (const el of cats.querySelectorAll("[data-cat]")) {
    el.classList.remove("active");
    el.setAttribute("aria-pressed", "false");
  }
  filter();
  document.getElementById("products").scrollIntoView({ behavior: "smooth" });
}
document.getElementById("searchForm").addEventListener("submit", (e) => {
  e.preventDefault();
  query = normalized(document.getElementById("searchInput").value);
  filter();
  if (query) window.bongoraInterest?.("search", { term: query });
  document.getElementById("products").scrollIntoView({ behavior: "smooth" });
});
document.getElementById("resetProducts").addEventListener("click", reset);

document.getElementById("cartBtn").addEventListener("click", () => {
  location.href = "/cart.html";
});
if (document.getElementById("year"))
  document.getElementById("year").textContent = new Date().getFullYear();
filter();
