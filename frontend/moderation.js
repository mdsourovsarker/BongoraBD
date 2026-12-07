"use strict";
window.addEventListener("DOMContentLoaded", async () => {
  const { api, esc, confirmAction } = BongoraOps,
    notice = document.querySelector("#review-notice"),
    results = document.querySelector("#review-results");
  try {
    const me = (await api("/api/me")).user;
    if (me?.role !== "admin") {
      notice.textContent = "Admin access required";
      return;
    }
    document.querySelector("form").onsubmit = async (e) => {
      e.preventDefault();
      try {
        const d = await api(
          "/api/reviews?" + new URLSearchParams(new FormData(e.target)),
        );
        results.innerHTML =
          d.reviews
            .map(
              (r) =>
                '<article class="ui-card"><strong>' +
                esc(r.fullname) +
                " · " +
                r.rating +
                "/5</strong><p>" +
                esc(r.body) +
                '</p><button data-review="' +
                r.id +
                '">Remove review</button></article>',
            )
            .join("") || "No reviews found.";
      } catch (e) {
        notice.textContent = e.message;
      }
    };
    results.onclick = (e) => {
      const b = e.target.closest("[data-review]");
      if (b)
        confirmAction(
          "Remove this review?",
          '<p class="full-width">This is an administrative moderation action.</p>',
          async () => {
            await api("/api/reviews/delete", {
              review_id: Number(b.dataset.review),
            });
            b.closest("article").remove();
          },
        );
    };
  } catch (e) {
    notice.textContent = e.message;
  }
});
