"use strict";
(() => {
  const slides = [...document.querySelectorAll(".bongora-slide")];
  if (!slides.length) return;
  let active = 0;
  const count = document.getElementById("slideCount");
  function show(i) {
    active = (i + slides.length) % slides.length;
    slides.forEach((s, n) => (s.hidden = n !== active));
    if (count) count.textContent = `${active + 1} / ${slides.length}`;
  }
  document
    .getElementById("slidePrev")
    ?.addEventListener("click", () => show(active - 1));
  document
    .getElementById("slideNext")
    ?.addEventListener("click", () => show(active + 1));
})();
