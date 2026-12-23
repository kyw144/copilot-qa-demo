---
key: SCRUM-4
type: Story
summary: Filter the product list by category and brand
status: Done
priority: Medium
labels: [catalog, web]
components: [Web Catalog]
reporter: Olena Kravets (Product Owner)
assignee: Andrii Bondar (Developer)
sprint: Sprint 42
storyPoints: 5
fixVersions: ["2026.12"]
created: 2026-11-10T09:30:00Z
updated: 2026-11-25T15:10:00Z
comments:
  - author: Marta Hnatiuk (QA Engineer)
    created: 2026-11-25T14:55:00Z
    body: |
      Tested on staging build 2026.11.25-rc1 in Chrome and Firefox. All criteria pass. One cosmetic issue (brand names wrap on narrow screens) is logged separately, not blocking.
---

## User story

As a shopper, I want to narrow the product list by category and brand so that I find the right tool without scrolling through the whole catalogue.

## Acceptance criteria

1. The filter panel lists the categories as a tree: Hand Tools, Power Tools and Other, each with its subcategories.
2. Ticking a parent category selects all its subcategories; unticking one subcategory leaves the others selected.
3. Brands are listed with checkboxes. Several brands can be selected at once.
4. Category and brand filters combine with AND between the two groups and OR within a group.
5. The product list updates without a page reload, and the number of results is shown above it.
6. If no product matches, the list shows "There are no products found."
7. Filters reset when the page is reloaded.
