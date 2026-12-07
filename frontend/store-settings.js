"use strict";
(() => {
  const { api, esc: E, dialog } = BongoraOps;
  document.addEventListener("click", async (e) => {
    if (!e.target.closest("[data-request-store]")) return;
    try {
      const [d, c] = await Promise.all([
        api("/api/seller/store"),
        api("/api/seller/categories"),
      ]);
      const s = d.store,
        dlg = dialog(
          "Request store changes",
          '<p>Current store details will stay public until an authorized administrator approves your request.</p><form class="modal-form"><label>Requested store name<input name="name" minlength="2" maxlength="100" required value="' +
            E(s.name) +
            '"></label><label>Requested category<select name="category" aria-label="Requested category">' +
            [...new Set([s.category, ...c.categories.map((x) => x.name)])]
              .map(
                (n) =>
                  '<option value="' +
                  E(n) +
                  '"' +
                  (n === s.category ? " selected" : "") +
                  ">" +
                  E(n) +
                  "</option>",
              )
              .join("") +
            '</select></label><label class="full-width">Requested description<textarea name="about" minlength="10" maxlength="500" required>' +
            E(s.about) +
            '</textarea></label><label class="full-width">Reason for these changes<textarea name="reason" minlength="10" maxlength="500" required placeholder="Explain why your store identity needs to change"></textarea></label><p class="ui-note full-width" role="status"></p><button class="ui-button" type="submit">Submit for approval</button><a class="ui-secondary" href="/store-requests.html">Request history</a></form>',
        );
      dlg.querySelector("form").onsubmit = async (ev) => {
        ev.preventDefault();
        const b = ev.target.querySelector("[type=submit]");
        b.disabled = true;
        try {
          const r = await api(
            "/api/seller/store",
            Object.fromEntries(new FormData(ev.target)),
          );
          dlg.querySelector("[role=status]").textContent = r.message;
          ev.target
            .querySelectorAll("input,select,textarea")
            .forEach((x) => (x.disabled = true));
          b.textContent = "Request submitted";
        } catch (err) {
          dlg.querySelector("[role=status]").textContent = err.message;
          b.disabled = false;
        }
      };
    } catch (err) {
      dialog("Unable to open store settings", "<p>" + E(err.message) + "</p>");
    }
  });
})();
