"use strict";
(async () => {
  try {
    const { user } = await window.bongoraMe(),
      customer = user?.role === "customer";
    document
      .querySelectorAll('.b-tool[href="/wishlist.html"]')
      .forEach((el) => (el.hidden = !!user && !customer));
    document
      .querySelectorAll("[data-role-account]")
      .forEach(
        (a) =>
          (a.href = !user
            ? "/signin.html"
            : user.role === "customer"
              ? "/profile.html"
              : user.role === "seller_staff"
                ? "/seller-staff.html"
                : user.role === "employee"
                  ? "/team.html"
                  : user.role === "admin"
                    ? "/admin.html"
                    : "/seller.html"),
      );
    document
      .querySelectorAll("[data-guest-nav]")
      .forEach((el) => (el.hidden = !!user));
    document
      .querySelectorAll("[data-customer-nav]")
      .forEach((el) => (el.hidden = !customer));
    document.querySelectorAll("[data-signout]").forEach((el) => {
      el.hidden = !user;
      el.onclick = async () => {
        el.disabled = true;
        try {
          const r = await fetch("/api/signout", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: "{}",
            credentials: "same-origin",
          });
          if (!r.ok) throw Error();
          location.assign("/");
        } catch {
          el.disabled = false;
          el.textContent = "Retry sign out";
        }
      };
    });
    if (user && ["customer", "seller", "admin"].includes(user.role)) {
      const parent = document.querySelector(".b-account-menu");
      if (parent) {
        const a = document.createElement("a");
        a.href = "/notifications.html";
        a.textContent = "Notifications & preferences";
        parent.append(a);
      }
    }
    if (user && !customer) {
      const nav =
        document.querySelector(".b-account-menu") ||
        document.querySelector(".navright,.market-header nav");
      if (nav && !nav.querySelector("[data-role-dashboard]")) {
        const a = document.createElement("a");
        a.dataset.roleDashboard = "";
        a.href =
          user.role === "seller_staff"
            ? "/seller-staff.html"
            : user.role === "employee"
              ? "/team.html"
              : user.role === "admin"
                ? "/admin.html"
                : user.role === "seller"
                  ? "/seller.html"
                  : "/seller-pending.html";
        a.textContent = "Dashboard";
        nav.append(a);
      }
    }
    if (user && ["admin", "seller"].includes(user.role)) {
      const parent = document.querySelector(".b-account-menu");
      if (parent) {
        const a = document.createElement("a");
        a.href = "/business.html";
        a.textContent = "Business Profile & Notices";
        parent.append(a);
      }
    }
    if (user?.role === "seller") {
      let busy = false;
      const refresh = async () => {
        if (busy || document.visibilityState !== "visible") return;
        busy = true;
        try {
          const r = await fetch("/api/business/notices", {
            credentials: "same-origin",
            signal: AbortSignal.timeout(10000),
          });
          if (!r.ok) return;
          const d = await r.json();
          const count = d.notices.filter((n) => !n.read_at).length;
          document.querySelectorAll('a[href="/business.html"]').forEach((a) => {
            let badge = a.querySelector("[data-seller-notice-count]");
            if (!badge) {
              badge = document.createElement("span");
              badge.dataset.sellerNoticeCount = "";
              badge.className = "unread-dot";
              badge.style.marginInlineStart = "8px";
              a.append(badge);
            }
            badge.textContent = count;
            badge.hidden = !count;
          });
        } catch {
        } finally {
          busy = false;
        }
      };
      refresh();
      setInterval(refresh, 30000);
    }
    if (user?.role === "admin") {
      const nav =
        document.querySelector(".b-account-menu") ||
        document.querySelector(".navright,.market-header nav,.sidebar");
      if (nav) {
        const a = document.createElement("a");
        a.href = "/workspace.html";
        a.textContent = "SEO & Marketing";
        nav.append(a);
      }
    }
  } catch {}
})();
try {
  const id = sessionStorage.getItem("bongora_placed_order");
  if (id) {
    sessionStorage.removeItem("bongora_placed_order");
    const el = document.createElement("p");
    el.className = "order-success";
    el.setAttribute("role", "status");
    el.textContent =
      "অর্ডার #" + id + " সফল হয়েছে। My Orders থেকে ট্র্যাক করুন।";
    document.body.prepend(el);
    setTimeout(() => el.remove(), 8000);
  }
} catch {}
