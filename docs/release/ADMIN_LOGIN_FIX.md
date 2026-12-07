# Admin sign-in follow-up

Admin sign-in is intentionally omitted from the public Account menu. Admins may
open `/admin-login.html` on the same running local server address. The page is
marked `noindex`; hiding the link does not replace authentication or access
controls. Customer Sign In remains a separate customer flow.

Fixed:
- Guest Account menu no longer advertises an Admin Sign In link.
- Customer login gives the correct portal instruction for an admin account.
- Login-only forms no longer reject an existing password based on the current
  registration length policy. Password creation policy is not weakened.
- No stored user/password hashes were reset, substituted or changed.

Executed: Chromium test with a synthetic existing admin account using an
8-character password: public menu does not expose Admin Sign In, direct local
login still creates the authenticated session and redirects to the Admin
dashboard. The owner's actual password was never requested or guessed.

The private archive still contains only the original uploaded data snapshot;
changes made later on another computer are not automatically included.
