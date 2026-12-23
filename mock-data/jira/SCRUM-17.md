---
key: SCRUM-17
type: Story
summary: Keep a discount code when the cart drops below its minimum
status: Ready for QA
priority: High
labels: [checkout, promotions, web]
components: [Web Checkout, Pricing Service]
reporter: Olena Kravets (Product Owner)
assignee: Marta Hnatiuk (QA Engineer)
parent: SCRUM-11
sprint: Sprint 43
storyPoints: 3
fixVersions: ["2027.1"]
created: 2026-11-30T09:20:00Z
updated: 2026-12-01T11:45:00Z
links:
  - type: relates to
    key: SCRUM-12
comments:
  - author: Marta Hnatiuk (QA Engineer)
    created: 2026-11-30T14:02:00Z
    body: |
      SCRUM-12's test cases are already in SHOPQA under Checkout/Discount codes. I assume we change those rather than add a second set?
  - author: Olena Kravets (Product Owner)
    created: 2026-11-30T16:30:00Z
    body: |
      Yes, please. The automatic removal from SCRUM-12 (my comment of 2026-11-20) goes away completely. Everything else about discount codes stays as it is.
---

## User story

As a **shopper**, I want **my discount code to stay in place when I remove something from the cart** so that **I don't have to find it and enter it again when I add items back**.

## Background

In usability testing of SCRUM-12, 7 of 12 shoppers lost their code after removing an item and didn't notice until the payment step. This story replaces the automatic removal agreed in SCRUM-12.

## Acceptance criteria

1. When a cart change makes an applied code no longer meet its minimum order value, the code stays applied but **inactive**: the discount line shows *"SAVE10 — Add €X.XX more to use this code."* (with the applied code in place of SAVE10, and X.XX the missing amount), and the order total no longer includes the discount.
2. When the subtotal reaches the code's minimum order value again, the discount is applied again automatically, without a page reload.
3. An inactive code can be removed with **Remove**, like an active one.
4. The inactive notice is announced to screen readers (WCAG 2.2 AA), like the other discount code messages.

## Business rules and test data

- The codes from SCRUM-12: SAVE10 (10 %, minimum €20.00), FIVEOFF (€5.00, minimum €15.00), BIGSALE30 (30 %, minimum €100.00).
- The minimum order value is still measured on the subtotal after sale prices, before the code, without shipping.
- Out of scope: a kept code that expires while it is inactive (a separate ticket).

## Technical notes

- `GET /api/cart/{cartId}` returns `discount.status` (`active` or `inactive`) and, for an inactive code, `discount.missingAmount`.
