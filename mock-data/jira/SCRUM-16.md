---
key: SCRUM-16
type: Story
summary: Choose a delivery method and a payment method at checkout
status: Ready for QA
priority: Medium
labels: [checkout, delivery, payments]
components: [Web Checkout]
reporter: Olena Kravets (Product Owner)
assignee: Marta Hnatiuk (QA Engineer)
parent: SCRUM-11
sprint: Sprint 43
storyPoints: 8
fixVersions: ["2027.1"]
created: 2026-11-19T10:00:00Z
updated: 2026-11-27T12:30:00Z
comments:
  - author: Marta Hnatiuk (QA Engineer)
    created: 2026-11-26T09:15:00Z
    body: |
      That's 3 countries × 3 delivery methods × 4 payment methods × 2 customer types = 72 combinations before constraints. We can't run all of them every sprint — let's agree on a reduced set.
---

## User story

As a **shopper**, I want to **choose how my order is delivered and how I pay** so that **I can use the options that suit me**.

## Acceptance criteria

1. The delivery country can be **Ukraine**, **Poland** or **Germany**.
2. Delivery methods are **Courier**, **Parcel locker** and **Store pickup**. Parcel locker is available only in Ukraine and Poland. Store pickup is available only in Ukraine.
3. Payment methods are **Card**, **Wallet** (Apple Pay / Google Pay), **Cash on delivery** and **Bank transfer**. Cash on delivery is available only for Courier and Parcel locker deliveries in Ukraine. Bank transfer is not available for Store pickup.
4. Customers are either **Guest** or **Registered**. Registered customers can pick a saved address; guests must enter an address, except for Store pickup.
5. Delivery fees: Courier €4.99 (free for orders of €50.00 or more), Parcel locker €2.99, Store pickup free. The fee is shown next to each method and included in the order total.
6. Unavailable combinations are hidden, not shown as disabled.
