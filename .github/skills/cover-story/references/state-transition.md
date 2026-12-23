# State transition testing

**Use for:** anything with a lifecycle — orders, payments, reset or invitation tokens, sessions, subscriptions, ticket statuses.

## Procedure

1. List the **states**, the **events** that move between them, and any **guards** (conditions such as "within 24 hours").
2. Draw the diagram (Mermaid `stateDiagram-v2` renders in Markdown on GitLab and GitHub) and fill a **state × event table**. Every empty cell is either "not allowed" or a requirement gap — find out which.
3. Derive the steps. Each path or invalid transition is one step ("Create an order and cancel it before paying" → "The order is Cancelled") of the case for the lifecycle criterion:
   - **valid transitions (0-switch coverage):** every allowed transition at least once; chaining them into a few realistic paths keeps the step count low;
   - **invalid transitions:** the risky "not allowed" cells — using something twice, acting after expiry or cancellation, skipping a step;
   - **guards:** boundary values on time- or count-based guards (just before / at / just after);
   - **1-switch** (pairs of transitions) only for high-risk flows, e.g. a "cancel → pay again" sequence.

## Worked example

Requirement: *"An order is Created, then Paid, Shipped and Delivered. Created and Paid orders can be cancelled (Paid ones are refunded). Unpaid orders expire after 24 hours."*

```mermaid
stateDiagram-v2
  [*] --> Created
  Created --> Paid: pay
  Created --> Cancelled: cancel
  Created --> Expired: 24 h without payment
  Paid --> Shipped: ship
  Paid --> Cancelled: cancel (refund)
  Shipped --> Delivered: deliver
```

| State \ event | pay | cancel | ship | deliver | 24 h pass |
|---|---|---|---|---|---|
| Created | → Paid | → Cancelled | ✘ | ✘ | → Expired |
| Paid | ✘ (no double charge) | → Cancelled + refund | → Shipped | ✘ | no change |
| Shipped | ✘ | ✘ | ✘ | → Delivered | no change |
| Delivered, Cancelled, Expired | ✘ | ✘ | ✘ | ✘ | no change |

Result: 6 valid transitions, covered by 4 paths (Created→Paid→Shipped→Delivered, Created→Cancelled, Created→Paid→Cancelled, Created→Expired), and invalid-transition steps for the risky cells: paying twice, paying an expired order, cancelling a shipped order. Boundary value analysis adds payment at 23:59:59 and at 24:00:01 after creation. That is 9 steps for one lifecycle criterion; if the ticket has a criterion per transition, spread them over those cases.
