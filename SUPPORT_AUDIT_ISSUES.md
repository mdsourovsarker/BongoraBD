# BongoraBD Support Audit — Issue Log

**Audit date:** 2026-11-22  
**Status:** Implemented and verified locally; no deployment or push performed.

## Summary

- **Confirmed open UX bugs:** 0
- **Open verification follow-ups:** 0
- **Confirmed critical support failures:** 0

The audit covered the customer support inbox, seller messaging, support and
refund/dispute tickets, admin support tools, help/FAQ pages, and the integrated
AI chatbot widget. The implementation and follow-up checks use synthetic
accounts and temporary databases. Browser and API regressions passed locally;
no public deployment or push was performed.

## Findings

### SUP-UI-001 — Signed-out users can still type in the support composer

- **Type / priority:** UX bug / Low
- **Status:** Completed
- **Observed:** On `/service-center.html` while signed out, the page displays
  “Please sign in first” and disables “New conversation”, but leaves the
  message field and “Send” button enabled. There is no active conversation, so
  submitting cannot send a message.
- **Expected:** Hide or disable the composer until the user signs in and selects
  a conversation, or present a clear sign-in action in its place.
- **Reproduce:** Open `/service-center.html` in a signed-out session, type in
  “Write a message”, and select “Send”.
- **Likely area:** `frontend/support-inbox.js` and
  `frontend/service-center.html`.
- **Resolution:** The composer, input, and send control are disabled while
  signed out or before a conversation is selected. The browser experience suite
  verified the signed-out state on both `/service-center.html` and `/chat.html`.

### SUP-QA-001 — Support-agent authorization checks need a compatible test environment

- **Type / priority:** Verification follow-up / Medium
- **Status:** Completed
- **Observed:** The configured test interpreter was Python 3.15.1 from
  `chatbot/.venv`, and it did not have Pillow installed. This prevented
  importing the governance/local-completion test modules, so the support-agent
  reply and role-permission test could not run in this audit.
- **Resolution:** Support-agent role and inbox tests passed in the available
  Python 3.15.1 environment:
  `tests/test_governance.py::test_employee_permissions_are_enforced_for_actual_mutations`
  and
  `tests/test_local_completion.py::test_inbox_scope_is_applied_before_limit_and_support_employee_can_reply`.

### SUP-QA-002 — Rerun two non-support failures from the broad experience suite

- **Type / priority:** Verification follow-up / Low
- **Status:** Completed
- **Observed:** The initial rerun exposed an invoice `503`; the PDF renderer's
  declared optional dependency (`requirements-invoice.txt`) was absent.
- **Resolution:** Restored that test dependency and reran the marketplace and
  experience suites: **53 passed**. The private-media test also passed. The
  marketplace browser experience suite and chatbot widget browser QA passed.

## Checks that passed

- Local service-center page loaded; its logged-out state showed the expected
  sign-in prompt.
- AI chatbot widget loaded on the support page and reported that its support
  server was connected.
- Synthetic tests passed for ticket ownership/seller support, support-chat
  creation and unread tracking, read-state authorization, and refund workflow.
- Product and order-item handoffs reached the owning seller; general support
  reached the admin inbox. Negative cross-seller access checks passed.
- The public catalog returned live availability, product/seller codes and
  verified alternatives; inactive variants were correctly treated as
  unavailable.
- Chatbot API/config tests: **34 passed**. Marketplace/experience tests:
  **53 passed**. Support-agent authorization checks: **2 passed**. The
  marketplace browser experience suite and chatbot widget Playwright QA passed.
- Chromium and the declared optional invoice-rendering test dependency were
  installed in the local environment only; project dependency manifests were
  not changed.

## Implemented unified support experience

**Status:** Implemented locally and verified; AI and marketplace databases
remain separate.

- Give customers one BongoraBD support interface and a continuous-looking
  conversation experience across AI assistance and human support.
- Product/order-specific requests route to the verified owning seller.
  General and unassigned requests route to BongoraBD support.
- Preserve recipient-specific threads and access controls behind the unified
  customer interface. A seller must never see another seller's messages or
  admin-only support content.
- Treat the AI as a participant/first-response service. For human handoff,
  disclose the recipient and pass an appropriate conversation summary without
  exposing unrelated/private data.
- Keep refund approvals and other formal workflows as structured case records;
  a chat reply alone must not approve a financial action.
- Human messages use the marketplace's existing access-controlled threads.
  The chatbot keeps its separate AI history; handoff passes only a bounded
  summary, with common contact details redacted. No database merge or legacy
  chat-history migration was performed.
- Product/order routing, general admin routing, in-widget human replies, and
  cross-seller privacy checks passed focused regressions.

## Implemented public product codes

**Status:** Implemented locally; internal database IDs and variant SKUs remain
unchanged.

- Preserve the existing immutable database product ID for internal references,
  order history, and foreign keys. Add a separate, human-friendly public product
  code rather than replacing or deriving authorization from the database ID.
- Use a server-generated code composed of BongoraBD's prefix, a stable public
  seller code, and a random product token. Example only:
  `BG-HN4K-P7R2WQ`.
- Assign each seller a unique seller code that does not change when the seller's
  display name changes. Resolve the product-to-seller relationship from the
  database; the visible code is for recognition, not access control.
- Enforce uniqueness in the database and handle an unlikely generation
  collision safely. Do not accept product codes submitted by the browser as
  authoritative.
- Keep variant SKUs separate; the public product code identifies the parent
  product. Existing orders and product references must continue using their
  current IDs.
- Existing sellers and products receive codes through an additive,
  uniqueness-constrained backfill. Product creation and bulk import assign
  codes server-side. The tested format is `BG-{seller_code}-P{random_token}`.

## Implemented product-availability replies

**Status:** Implemented against verified marketplace catalog data.

- If a verified product is out of stock, respond politely and naturally in the
  customer's language. Replies apologize and may offer only catalog-confirmed,
  in-stock alternatives:

  > “স্যার/ম্যাডাম, দুঃখিত—[পণ্যের নাম] এই মুহূর্তে স্টকে নেই। অসুবিধার জন্য
  > আন্তরিকভাবে দুঃখিত। চাইলে নিচের বর্তমানে স্টকে থাকা কাছাকাছি পণ্যগুলো
  > দেখতে পারেন।”

- Do not claim a restock date or promise restocking when it is not verified.
- Offer alternatives only when the catalog confirms that the suggested products
  are currently available; do not imply an alternative has been selected for
  the customer.
- Avoid repeating the exact same wording in consecutive replies. Vary phrasing
  naturally using the product and conversation context, while keeping stock,
  price, and restock facts unchanged. Do not randomize wording in a way that
  creates contradictory claims.
- Do not claim that a restock notification or seller follow-up was created
  unless that function actually exists and succeeded.

## Remaining deployment requirement

Configure the chatbot's marketplace API origin and the marketplace's chatbot
API/origin settings in the target environment, then verify over HTTPS before
enabling this integration publicly. Local verification does not establish
production connectivity.

