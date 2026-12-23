---
key: SCRUM-12
type: Story
summary: Apply a discount code at checkout
status: Ready for QA
priority: High
labels: [checkout, promotions, web]
components: [Web Checkout, Pricing Service]
reporter: Olena Kravets (Product Owner)
assignee: Marta Hnatiuk (QA Engineer)
parent: SCRUM-11
sprint: Sprint 42
storyPoints: 5
fixVersions: ["2027.1"]
created: 2026-11-18T09:12:00Z
updated: 2026-11-27T14:03:00Z
links:
  - type: relates to
    key: SCRUM-14
attachments:
  - name: checkout-discount-field.png
    mimeType: image/png
    description: Mockup of the order summary panel with the "Discount code" field below the item list.
comments:
  - author: Marta Hnatiuk (QA Engineer)
    created: 2026-11-20T10:31:00Z
    body: |
      What should happen if the cart changes after a code has been applied — e.g. an item is removed and the subtotal drops below the code's minimum order value?
  - author: Olena Kravets (Product Owner)
    created: 2026-11-20T15:47:00Z
    body: |
      Good catch. The code must be re-validated on every cart change. If it is no longer valid, remove it automatically and show the notice
      "Your code SAVE10 was removed because your order no longer meets its conditions."
      Please treat this as an additional acceptance criterion.
  - author: Taras Melnyk (Developer)
    created: 2026-11-25T08:05:00Z
    body: |
      FYI for testing: the minimum order value is checked against the subtotal AFTER item-level sale prices and BEFORE the code is applied. Shipping is never part of the subtotal.
---

## User story

As a **shopper**, I want to **apply a discount code at checkout** so that **I pay the promotional price I was promised**.

## Background

Marketing runs code-based promotions (newsletter, partners, influencers). Today only support agents can apply codes, which costs about 120 support tickets a week.

## Acceptance criteria

1. The order summary step of checkout shows a **Discount code** field and an **Apply** button.
2. Codes are 6–12 characters long, letters and digits only, and are **case-insensitive**. Leading and trailing spaces are ignored.
3. A valid **percentage** code reduces the merchandise subtotal by its percentage. The discount is capped at **€50.00** per order. Shipping is never discounted.
4. A valid **fixed-amount** code reduces the merchandise subtotal by its amount, but the subtotal never goes below **€0.00**.
5. Every code has a **minimum order value**. If the subtotal is below it, the code is rejected with: *"Add €X.XX more to use this code."* (X.XX is the missing amount).
6. Unknown or expired codes are rejected with: *"This code is invalid or has expired."* The order total does not change.
7. Only **one code per order**. Applying a second code shows the confirmation *"Replace SAVE10 with FIVEOFF?"*; confirming replaces the first code.
8. After a code is applied, a discount line (code and amount) is shown and the order total updates **without a page reload**. The shopper can remove the code with **Remove**.
9. Errors are announced to screen readers and the field has a visible label (WCAG 2.2 AA).

## Business rules and test data

| Code      | Type    | Value | Minimum order | Valid until          |
|-----------|---------|-------|---------------|----------------------|
| SAVE10    | percent | 10 %  | €20.00        | 2027-12-31           |
| FIVEOFF   | fixed   | €5.00 | €15.00        | 2027-12-31           |
| BIGSALE30 | percent | 30 %  | €100.00       | 2027-12-31           |
| SUMMER24  | percent | 15 %  | €0.00         | 2024-09-30 (expired) |

- Currency: EUR. Amounts are rounded half-up to 2 decimals.
- Out of scope: codes limited to specific products or categories (a separate ticket), stacking several codes.

## Technical notes

- `POST /api/cart/{cartId}/discount` with body `{ "code": "SAVE10" }` applies a code; `DELETE /api/cart/{cartId}/discount` removes it.
- Validation errors return HTTP 422 with an `errorCode`: `CODE_INVALID`, `CODE_EXPIRED` or `MIN_ORDER_NOT_MET`.
