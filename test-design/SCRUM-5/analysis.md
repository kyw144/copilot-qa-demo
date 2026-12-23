# SCRUM-5 — Filter products by a price range: test analysis

| | |
|---|---|
| Ticket | [SCRUM-5](https://your-site.atlassian.net/browse/SCRUM-5) (Story, In Testing, priority Medium) |
| Ticket last updated | 2026-12-08T07:35:16.311+02:00 |
| Analysed by | Codex |
| Verdict | Ready with questions |

## Summary

Shoppers narrow the product list with a two-handle price slider. The important checks are the slider's limits and minimum gap, which products appear when price is combined with category and brand, and whether on-sale products are included using their sale price.

## Sources

| Source | Read |
|---|---|
| Ticket and comments | Live Jira description, including Developer and QA notes; 0 Jira comments; no attachments |
| Subtasks | None; `parent = SCRUM-5` returned no issues |
| Linked tickets and parent epic | No formal issue links or parent. Read [SCRUM-4](https://your-site.atlassian.net/browse/SCRUM-4), referenced by AC-5; 0 comments. |
| Development work (pull requests, commits) | The Jira Development field was empty. Atlassian's indexed PR search returned no match for `SCRUM-5`; no branches or commits were reviewed. The staging build comes from the Developer note. |
| Existing coverage | Live Qase `SHOPQA`: project and active Catalog cases, plus the steps of the price-sort case |

## Acceptance criteria

| ID | Criterion | Source |
|---|---|---|
| AC-1 | “A slider with two handles sets the range. The scale runs from €0 to €200 in steps of €1.” | SCRUM-5 description, criterion 1 |
| AC-2 | “The default range is €1 to €100.” | SCRUM-5 description, criterion 2 |
| AC-3 | “The handles cannot cross: the minimum stays at least €1 below the maximum.” | SCRUM-5 description, criterion 3 |
| AC-4 | “The current range is shown as text next to the slider, for example \"€1 – €100\".” | SCRUM-5 description, criterion 4 |
| AC-5 | “The price filter combines with the category and brand filters from SCRUM-4.” | SCRUM-5 description, criterion 5; SCRUM-4 supplies existing filter behavior |
| AC-6 | “Sale products are filtered by their sale price.” | SCRUM-5 description, criterion 6 |
| AC-7 (not in TMS scope) | “The slider sends one request when the handle is released, not while dragging.” | Developer note in SCRUM-5 description; no separate author/date given |

## Existing coverage

Target suite: `SHOPQA` → `Catalog` (ID 1). No active cases tagged or sourced to SCRUM-5 or SCRUM-4, and no Jira comments named published case IDs. The three active cases in the suite are all from SCRUM-7; none cover price filtering. No updates, retirements, or keep entries are needed.

| TMS case | Title | From ticket | Decision | Why |
|---|---|---|---|---|
| SHOPQA-3 | Price sorting still orders by price after the name-sort fix | SCRUM-7 | Leave out | Read its steps: they change sort order, never set a price range or check which products remain. |
| SHOPQA-1, SHOPQA-2 | Name sorting, descending and ascending | SCRUM-7 | Leave out | Name ordering is independent of price filtering. |

## Business rules and test data

- **Entry point and actor:** a shopper opens the storefront product list, sees the filter panel, selects a price range, and uses the filtered list. Start default checks in separate fresh sessions rather than assuming a reload policy for the slider.
- **Category and brand:** SCRUM-4 specifies “AND between the two groups and OR within a group.” Add price as a further restriction. Use two non-overlapping leaf categories and two selectable brands from the test catalogue. For a combined selection with no matches, SCRUM-4 says “There are no products found.”
- **Bounds versus increments:** €1 is the handle increment. Fixture prices at €0.01 either side of selected bounds detect result filtering errors hidden by whole-euro products. Use a €20–€50 selection for the main checks.
- **Sale price:** compare products where regular and sale prices fall on opposite sides of the selected range, with ordinary-price and both-in/both-out controls. Fixture amounts are chosen test data, not catalogue claims.
- **Request timing:** Developer says “Deployed to staging in 2026.12.03-rc2.” Use a build with the change and observe only product-filter requests in the browser's Network panel. The ticket specifies no endpoint, payload, status code or timing SLA.

## Test approach

| Rule / area | Technique | Why |
|---|---|---|
| Slider range and increment | Boundary value analysis; equivalence partitioning | Try €0/€1 and €199/€200, movement past both ends, and an in-between pointer position. |
| Default and displayed range | Checklist | Check both defaults on a fresh visit, then confirm the adjacent text reflects changes to either handle. |
| Handle separation | Boundary value analysis | Reach a €1 gap from each direction; try a €0 gap and crossing from both handles. |
| Price, category and brand together | Decision table; boundary value analysis | Include an all-match row and isolate failure of each criterion. Exercise OR with two values per SCRUM-4 group and check items one cent inside/outside each price bound. |
| Regular price vs. sale price | Decision table | Put the two prices on opposite sides of the range in both directions to distinguish the intended comparison from the wrong one. |
| Drag and release | State transition | Observe pointer held, movement paused with pointer still held, release, and settle, once per handle with distinct values. |

The core combined-filter decision table holds non-tested conditions valid so one exclusion cannot mask another:

| Category matches | Brand matches | Price in range | Visible? |
|---|---|---|---|
| Yes | Yes | Yes | Yes |
| No | Yes | Yes | No |
| Yes | No | Yes | No |
| Yes | Yes | No | No |

When any one condition fails, further failures cannot change the outcome. The test uses independent controls for the three one-condition failures.

**Local-only check — SCRUM-5-TC-07.** Excluded from the Qase publish batch at the user's request. Release, not a pause during the drag, commits a changed range:

```mermaid
stateDiagram-v2
    Ready --> Holding: Press and move a handle
    Holding --> Holding: Move or pause while held (no request)
    Holding --> Refreshing: Release at a changed value (one request)
    Refreshing --> Ready: Result refresh settles
```

1. Open the product list in a fresh session. Open the Network panel, let the catalogue traffic settle, and clear the log. Count only requests for the filtered product list.
2. Drag the minimum from €1 through several values to €20 and pause while still holding it. No product-filter request should start.
3. Release the minimum at €20 and wait for the result refresh. Exactly one product-filter request should start after release.
4. Clear the log. Drag the maximum from €100 through several values to €50 and pause while still holding it. No product-filter request should start.
5. Release the maximum at €50 and wait for the result refresh. Exactly one product-filter request should start after release.

Out of scope: sorting, checkout totals, and unspecified API contracts. Explore keyboard operability, focus and screen-reader identification of the two handles, and stale results after rapid successive releases; these are not acceptance assertions in this draft.

## Risks

| Risk | Impact | Likelihood | Covered by |
|---|---|---|---|
| Exact-price products are hidden or out-of-range products appear | High | Medium | SCRUM-5-TC-05 |
| A sale item is evaluated against its regular price | High | Medium | SCRUM-5-TC-06 |
| Changing price drops the selected category or brand | High | Medium | SCRUM-5-TC-05 |
| The slider enters an invalid range or displays stale values | Medium | Medium | SCRUM-5-TC-01 through SCRUM-5-TC-04 |
| Dragging floods the catalogue with requests or release sends duplicates | Medium | Medium | SCRUM-5-TC-07 (local only) |

## Open questions

1. Should products priced exactly at either selected bound be included? The QA note asks about the upper handle and records the working assumption “inclusive on both ends.” *(affects SCRUM-5-TC-05)*
2. Must the initial €1–€100 range filter the results immediately, or does it only initialise the handles until the shopper makes a selection? The draft checks initial handle values and does not require initial filtering. *(affects SCRUM-5-TC-02)*

## Assumptions

- Products priced exactly at either selected bound are included (see open question 1).
