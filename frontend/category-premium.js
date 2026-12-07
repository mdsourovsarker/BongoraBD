document.getElementById("sort")?.addEventListener("change", (e) => {
  const grid = document.getElementById("productGrid");
  const cards = [...grid.querySelectorAll(".product")];
  cards.sort((a, b) => {
    const pa =
        Number(a.querySelector(".price")?.textContent.replace(/[^\d.]/g, "")) ||
        0,
      pb =
        Number(b.querySelector(".price")?.textContent.replace(/[^\d.]/g, "")) ||
        0;
    return e.target.value === "low"
      ? pa - pb
      : e.target.value === "high"
        ? pb - pa
        : 0;
  });
  cards.forEach((x) => grid.append(x));
});
