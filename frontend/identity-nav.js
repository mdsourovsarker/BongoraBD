"use strict";
(() => {
  window
    .bongoraMe?.()
    .then(({ user, staff }) => {
      if (!user) return;
      const parent =
        document.querySelector(".sidebar .side-footer") ||
        document.querySelector(".sidebar") ||
        document.querySelector(".b-account-menu");
      if (!parent) return;
      const links =
        user.role === "admin"
          ? [
              ["/private-documents.html", "Seller verification documents"],
              ["/financial-approvals.html", "Financial approvals"],
              ["/accounts.html", "Customer & seller access"],
              ["/security-center.html", "Security observations"],
              ["/account-recovery.html", "Account recovery requests"],
              ["/team.html", "Team & employees"],
              ["/store-requests.html", "Store change requests"],
            ]
          : user.role === "employee"
            ? [
                ["/team.html", "Staff profile & tools"],
                ...((staff?.permissions || []).some((x) =>
                  ["finance_manage", "finance_approve"].includes(x),
                )
                  ? [["/financial-approvals.html", "Financial approvals"]]
                  : []),
              ]
            : user.role === "seller_staff"
              ? [["/seller-staff.html", "Store staff workspace"]]
              : user.role === "seller"
                ? [
                    ["/seller-staff.html", "Store staff & permissions"],
                    ["/bulk-products.html", "Bulk product import"],
                    ["/private-documents.html", "Verification documents"],
                    ["/store-requests.html", "Store change requests"],
                  ]
                : [];
      for (const [href, text] of links) {
        if (parent.querySelector('a[href="' + href + '"]')) continue;
        const a = document.createElement("a");
        a.href = href;
        a.textContent = text;
        a.className = "identity-link";
        parent.append(a);
        if (href === "/store-requests.html")
          fetch("/api/store-changes?summary=1", {
            credentials: "same-origin",
            cache: "no-store",
          })
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => {
              if (d?.pending)
                a.textContent = text + " (" + d.pending + " pending)";
            })
            .catch(() => {});
      }
    })
    .catch(() => {});
})();
