"use strict";
(() => {
  const topic = new URLSearchParams(location.search).get("topic") || "about";
  const content = window.BONGORA_INFO_CONTENT;
  document.querySelector(".help-topics").open =
    !matchMedia("(max-width:800px)").matches;
  document.querySelectorAll(".help-topics a").forEach((a) => {
    if (new URL(a.href).searchParams.get("topic") === topic)
      a.setAttribute("aria-current", "page");
  });
  function paint() {
    const d = content[topic] || content.about,
      lang = BongoraI18n.language;
    document.querySelector("#info-title").textContent = BongoraI18n.t(d.key);
    const root = document.querySelector("#info-content");
    root.replaceChildren();
    for (const item of d[lang] || d.en) {
      if (topic === "faq") {
        const details = document.createElement("details");
        details.className = "faq-item";
        const question = document.createElement("summary");
        question.textContent = item.question;
        const answer = document.createElement("p");
        answer.textContent = item.answer;
        answer.style.lineHeight = "1.9";
        details.append(question, answer);
        root.append(details);
        continue;
      }
      const p = document.createElement("p");
      p.textContent = item;
      p.style.lineHeight = "1.9";
      root.append(p);
    }
  }
  paint();
  document.addEventListener("bongorabd:language", paint);
})();
