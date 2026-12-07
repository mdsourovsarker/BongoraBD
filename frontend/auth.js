/* Bongora v0.4: requests to the local Python server, not a production API. */
const forms = document.querySelectorAll("form[data-demo]");
forms.forEach((form) =>
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const mode = form.dataset.demo;
    const msg = form.querySelector(".message");
    const button = form.querySelector("button.primary");
    const data = Object.fromEntries(new FormData(form).entries());
    if (
      ["signup", "seller-register"].includes(mode) &&
      data.password !== data.confirm
    ) {
      msg.textContent = "পাসওয়ার্ড দুটি মিলছে না।";
      msg.classList.add("show");
      return;
    }
    const endpoint = {
      signup: "/api/signup",
      signin: "/api/signin",
      "seller-register": "/api/seller-register",
      "seller-signin": "/api/seller-signin",
      "admin-signin": "/api/admin-signin",
    }[mode];
    button.disabled = true;
    msg.textContent = "অনুগ্রহ করে অপেক্ষা করুন...";
    msg.classList.add("show");
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const result = await response.json();
      msg.textContent = result.message || result.error || "একটি সমস্যা হয়েছে।";
      if (response.ok) {
        form.reset();
        if (mode === "signup") {
          window.location.href = "/signin.html";
          return;
        }
        if (
          mode === "signin" ||
          mode === "seller-signin" ||
          mode === "admin-signin"
        ) {
          const me = await fetch("/api/me", {
            credentials: "same-origin",
          }).then((r) => r.json());
          const role = me.user?.role;
          const candidate = new URLSearchParams(location.search).get("next");
          let target = "/";
          try {
            const url = new URL(candidate || "/", location.origin);
            if (
              (url.origin === location.origin &&
                [
                  "/",
                  "/index.html",
                  "/product.html",
                  "/products.html",
                  "/category.html",
                  "/store.html",
                  "/profile.html",
                  "/wishlist.html",
                ].includes(url.pathname)) ||
              (url.origin === location.origin &&
                /^\/p\/\d+\/[^/]+$/.test(url.pathname))
            )
              target = url.pathname + url.search + url.hash;
          } catch {}
          window.location.href =
            role === "seller_staff"
              ? "seller-staff.html"
              : role === "employee"
                ? "team.html"
                : role === "admin"
                  ? "admin.html"
                  : role === "seller"
                    ? "seller.html"
                    : role === "seller_pending"
                      ? "seller-pending.html"
                      : target;
        }
        if (mode === "seller-register")
          msg.textContent += " Seller Sign In দিয়ে Status দেখতে পারবেন।";
      }
    } catch {
      msg.textContent =
        "সার্ভারের সাথে যোগাযোগ হয়নি। README অনুযায়ী Python সার্ভার চালু করুন।";
    } finally {
      button.disabled = false;
    }
  }),
);
