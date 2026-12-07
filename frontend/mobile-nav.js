"use strict";
(() => {
  const nav = document.querySelector(".b-nav");
  if (!nav) return;
  const button = nav.querySelector(".mobile-menu-toggle"),
    dialog = document.getElementById("customer-menu");
  if (!button || !dialog) return;
  const close = () => {
    dialog.close();
    button.setAttribute("aria-expanded", "false");
    button.focus();
  };
  button.onclick = () => {
    dialog.showModal();
    button.setAttribute("aria-expanded", "true");
  };
  dialog.querySelector("[data-close-menu]").onclick = close;
  dialog.addEventListener("cancel", (e) => {
    e.preventDefault();
    close();
  });
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) close();
  });
  dialog.addEventListener("close", () =>
    button.setAttribute("aria-expanded", "false"),
  );
  const media = matchMedia("(max-width:760px)");
  media.addEventListener("change", () => {
    if (!media.matches && dialog.open) dialog.close();
  });
  document.querySelectorAll(".mobile-bottom a").forEach((a) => {
    if (new URL(a.href).pathname === location.pathname)
      a.setAttribute("aria-current", "page");
  });
  window
    .bongoraMe?.()
    .then(({ user }) => {
      document.querySelectorAll("[data-mobile-account]").forEach((a) => {
        a.href = !user
          ? "/signin.html"
          : user.role === "customer"
            ? "/profile.html"
            : user.role === "seller_staff"
              ? "/seller-staff.html"
              : user.role === "employee"
                ? "/team.html"
                : user.role === "admin"
                  ? "/admin.html"
                  : user.role === "seller"
                    ? "/seller.html"
                    : "/seller-pending.html";
      });
      if (user && user.role !== "customer")
        document.querySelectorAll("[data-mobile-wishlist]").forEach((a) => {
          a.href =
            user.role === "seller_staff"
              ? "/seller-staff.html"
              : user.role === "employee"
                ? "/team.html"
                : "/orders.html";
          a.querySelector("span").textContent = [
            "employee",
            "seller_staff",
          ].includes(user.role)
            ? "Workspace"
            : "Orders";
          a.removeAttribute("data-mobile-wishlist");
        });
    })
    .catch(() => {});
  const bar = document.querySelector(
    ".top,.announcement-bar,.announcement,.top-strip",
  );
  if (bar && !bar.querySelector("[data-dismiss-announcement]")) {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.dismissAnnouncement = "";
    b.setAttribute("aria-label", "Dismiss announcement");
    b.textContent = "×";
    b.onclick = () => {
      bar.hidden = true;
      try {
        sessionStorage.setItem("bongora-announcement-dismissed", "1");
      } catch {}
    };
    bar.append(b);
    try {
      if (sessionStorage.getItem("bongora-announcement-dismissed"))
        bar.hidden = true;
    } catch {}
  }
})();
