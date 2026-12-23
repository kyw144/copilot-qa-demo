---
key: SCRUM-5
type: Story
summary: Filter products by a price range
status: In Testing
priority: Medium
labels: [catalog, web]
components: [Web Catalog]
reporter: Olena Kravets (Product Owner)
assignee: Marta Hnatiuk (QA Engineer)
sprint: Sprint 42
storyPoints: 3
fixVersions: ["2027.1"]
created: 2026-11-18T10:00:00Z
updated: 2026-12-04T09:20:00Z
comments:
  - author: Andrii Bondar (Developer)
    created: 2026-12-03T17:40:00Z
    body: |
      Deployed to staging in 2026.12.03-rc2. The slider sends one request when the handle is released, not while dragging.
  - author: Marta Hnatiuk (QA Engineer)
    created: 2026-12-04T09:20:00Z
    body: |
      Started testing. Question for Olena: should a product priced exactly at the upper handle's value be included? I assume yes (inclusive on both ends).
---

## User story

As a shopper, I want to set a minimum and a maximum price so that I only see products I can afford.

## Acceptance criteria

1. A slider with two handles sets the range. The scale runs from €0 to €200 in steps of €1.
2. The default range is €1 to €100.
3. The handles cannot cross: the minimum stays at least €1 below the maximum.
4. The current range is shown as text next to the slider, for example "€1 – €100".
5. The price filter combines with the category and brand filters from SCRUM-4.
6. Sale products are filtered by their sale price.
