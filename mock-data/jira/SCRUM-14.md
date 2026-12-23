---
key: SCRUM-14
type: Bug
summary: Cart total is not recalculated when an item quantity is set to 0
status: Ready for QA
priority: High
severity: Major
labels: [cart, regression-risk]
components: [Web Cart]
reporter: Marta Hnatiuk (QA Engineer)
assignee: Marta Hnatiuk (QA Engineer)
environment: Production 2026.11.3 — Chrome 131 on Windows 11; also reproduced in Safari 18 on iOS 18
affectsVersions: ["2026.11.3"]
fixVersions: ["2027.1"]
created: 2026-11-21T13:45:00Z
updated: 2026-11-28T10:15:00Z
links:
  - type: relates to
    key: SCRUM-12
comments:
  - author: Taras Melnyk (Developer)
    created: 2026-11-28T10:15:00Z
    body: |
      Root cause: the quantity input handler skipped the recalculation when the new value was falsy (0).
      Fix: 0 is now treated as "remove line item". While there I also fixed negative quantities being accepted via the keyboard arrow keys.
      Fixed in build 2026.11.28-rc2, deployed to staging.
  - author: Olena Kravets (Product Owner)
    created: 2026-11-28T11:02:00Z
    body: |
      Confirming the expected behaviour: setting the quantity to 0 removes the item from the cart, exactly like the Remove button. No confirmation dialog.
---

## Steps to reproduce

1. Add 2 × "Trail Running Socks" (€12.00 each) and 1 × "Water Bottle 750 ml" (€18.00) to the cart.
2. Open the cart. The subtotal shows €42.00.
3. In the quantity field of "Trail Running Socks", type `0` and press Tab.

## Expected result

The socks line is removed and the subtotal shows €18.00.

## Actual result

The line stays in the cart with quantity 0 and the subtotal still shows €42.00. Proceeding to checkout charges €42.00.

## Notes

- Allowed quantity per cart line: 1–99.
- Happens with both mouse and keyboard input into the field. Using the "−" button down to 0 works correctly.
