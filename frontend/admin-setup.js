"use strict";
const form = document.getElementById("adminSetup");
const statusText = document.getElementById("status");
const message = document.getElementById("message");
fetch("/api/admin/setup-status", { cache: "no-store" })
  .then((r) => r.json())
  .then((data) => {
    if (!data.bootstrap_configured) {
      statusText.textContent =
        "Owner-কে Worker-এ ADMIN_BOOTSTRAP_TOKEN configure করতে হবে।";
      form.hidden = true;
    } else if (!data.setup_available) {
      statusText.textContent =
        "Admin setup বন্ধ। Admin ইতিমধ্যে তৈরি হয়েছে বা setup claim চলছে।";
      form.hidden = true;
    } else statusText.textContent = "আপনার প্রথম Admin Account তৈরি করুন।";
  })
  .catch(() => {
    statusText.textContent = "Server চালু আছে কি না দেখুন।";
  });
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!form.reportValidity()) return;
  const data = Object.fromEntries(new FormData(form).entries());
  if (data.password !== data.confirm) {
    message.textContent = "পাসওয়ার্ড দুটি মিলছে না।";
    message.classList.add("show");
    return;
  }
  const button = form.querySelector("button");
  button.disabled = true;
  try {
    const res = await fetch("/api/admin/first-setup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(data),
    });
    const out = await res.json();
    message.textContent = out.message || out.error || "Error";
    message.classList.add("show");
    if (res.ok) {
      form.reset();
      form.hidden = true;
      statusText.textContent = "Setup সম্পন্ন। Admin Sign In করুন।";
    }
  } catch {
    message.textContent = "Server connection failed.";
    message.classList.add("show");
  } finally {
    button.disabled = false;
  }
});
