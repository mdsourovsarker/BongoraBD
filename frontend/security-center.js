"use strict";
(() => {
  const output = document.getElementById("security-observations"),
    status = document.getElementById("security-status");
  const node = (tag, text) => {
    const n = document.createElement(tag);
    n.textContent = text;
    return n;
  };
  async function load() {
    try {
      const response = await fetch("/api/security/overview", {
          credentials: "same-origin",
          cache: "no-store",
          signal: AbortSignal.timeout(15000),
        }),
        d = await response.json();
      if (!response.ok) throw Error(d.error);
      output.replaceChildren();
      status.textContent = d.scope;
      const summary = node("section", "");
      summary.className = "ui-card";
      summary.append(
        node("h2", "Controls and backup status"),
        node(
          "p",
          "Privileged MFA enforcement: " +
            (d.privileged_mfa_enforced
              ? "Enabled"
              : "Not enabled — enroll staff and save recovery codes before enforcement"),
        ),
        node(
          "p",
          "Latest local backup verification: " + JSON.stringify(d.backup),
        ),
        node(
          "p",
          "Financial review threshold: BDT " +
            (d.financial_alert_threshold_paisa / 100).toFixed(2),
        ),
      );
      const a = node("a", "Account Security / authenticator setup");
      a.href = "/account-security.html";
      summary.append(a);
      output.append(summary);
      for (const [heading, rows] of [
        [
          "Failed authentication in the last 24 hours",
          d.failed_authentication_last_24h,
        ],
        ["Recent authentication failures", d.recent_auth_events],
        ["Privileged account changes", d.privileged_changes],
        ["Large refunds requiring review", d.large_refunds],
        ["Large payout requests requiring review", d.large_payouts],
      ]) {
        const section = node("section", "");
        section.className = "ui-card";
        section.append(node("h2", heading));
        if (!rows.length)
          section.append(node("p", "No matching recorded events."));
        for (const row of rows) {
          const text = Object.entries(row)
            .map(([k, v]) => k + ": " + v)
            .join(" · ");
          section.append(node("p", text));
        }
        output.append(section);
      }
    } catch (e) {
      status.textContent = e.message;
    }
  }
  document.getElementById("security-refresh").onclick = load;
  load();
})();
