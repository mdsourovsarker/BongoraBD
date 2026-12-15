"use strict";
(() => {
  const root = document.documentElement;
  const storageKey = "bongora-theme";
  const systemTheme = () =>
    window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  function readTheme() {
    try {
      const saved = localStorage.getItem(storageKey);
      return saved === "dark" || saved === "light" ? saved : systemTheme();
    } catch (error) {
      console.warn("Theme preference storage is unavailable.", error);
      return systemTheme();
    }
  }
  function applyTheme(theme) {
    root.dataset.theme = theme;
    root.style.colorScheme = theme;
    const button = document.querySelector(".theme-toggle");
    if (!button) return;
    const next = theme === "dark" ? "light" : "dark";
    button.setAttribute("aria-label", `Switch to ${next} mode`);
    button.setAttribute("title", `Switch to ${next} mode`);
    button.setAttribute("aria-pressed", String(theme === "dark"));
    button.innerHTML =
      '<span class="theme-toggle-icon" aria-hidden="true">' +
      (theme === "dark" ? "☀" : "☾") +
      "</span><span class=\"theme-toggle-label\">" +
      (theme === "dark" ? "Light" : "Dark") +
      "</span>";
  }
  function mountToggle() {
    if (document.querySelector(".theme-toggle")) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "theme-toggle";
    button.addEventListener("click", () => {
      const next = root.dataset.theme === "dark" ? "light" : "dark";
      try {
        localStorage.setItem(storageKey, next);
      } catch (error) {
        console.warn("Could not save the theme preference.", error);
      }
      applyTheme(next);
      window.dispatchEvent(new CustomEvent("bongorabd:theme", { detail: next }));
    });
    const host = document.querySelector(
      ".b-nav .navright, .topbar .account, .utility-header nav, .market-header nav, .site-header nav",
    );
    if (host) {
      button.classList.add("theme-toggle-inline");
      host.append(button);
    } else {
      button.classList.add("theme-toggle-dock");
      document.body.append(button);
    }
    applyTheme(root.dataset.theme || readTheme());
  }

  applyTheme(root.dataset.theme || readTheme());
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", mountToggle, { once: true });
  else mountToggle();
  window.addEventListener("storage", (event) => {
    if (event.key === storageKey) applyTheme(readTheme());
  });
  window
    .matchMedia("(prefers-color-scheme: dark)")
    .addEventListener("change", (event) => {
      try {
        if (localStorage.getItem(storageKey)) return;
      } catch (error) {
        console.warn("Could not read the theme preference.", error);
      }
      applyTheme(event.matches ? "dark" : "light");
    });
})();
