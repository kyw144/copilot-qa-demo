# Mock data

## Jira tickets: `jira/*.md`

Each Markdown file is one issue. The YAML front matter holds the fields, and the body is the description. The mock Jira server re-reads the folder on every call, so you can add or edit a ticket in the middle of a demo.

```markdown
---
key: SCRUM-199                   # required; the project comes from the prefix
type: Story                      # required: Epic, Story, Bug, Task
summary: Short title             # required
status: Ready for QA             # required: To Do, In Progress, Ready for QA, In Testing, Done
created: 2026-11-30T09:00:00Z    # required
updated: 2026-11-30T09:00:00Z    # required
priority: High                   # optional fields from here on
labels: [checkout]
components: [Web Checkout]
reporter: Name (Role)
assignee: Name (Role)
parent: SCRUM-11                 # epic
sprint: Sprint 42                # open sprint: Sprint 42, future sprint: Sprint 43
storyPoints: 3
severity: Major                  # bugs
environment: Production …        # bugs
fixVersions: ["2027.1"]
affectsVersions: ["2026.11.3"]
links:
  - type: relates to             # relates to, blocks, is blocked by, duplicates, is duplicated by, clones, is cloned by
    key: SCRUM-12
attachments:
  - name: mockup.png
    description: What the attachment shows
comments:
  - author: Name (Role)
    created: 2026-11-30T10:00:00Z
    body: |
      Comment text. Put acceptance-criteria changes here to see whether the analysis picks them up.
---

## User story

As a …, I want … so that …

## Acceptance criteria

1. …
```

`_projects.yaml` lists the projects. Files starting with `_` and `README.md` are not issues.

Comments and status changes Copilot makes are stored in `.demo-state/jira-state.json`; the ticket files themselves never change. `npm run demo:reset` clears the state.

SCRUM-11 to SCRUM-17 are the demo's main tickets (the table in the [README](../README.md#demo-tickets)). SCRUM-4 to SCRUM-10 fill the rest of the backlog in other statuses; SCRUM-4, SCRUM-5 and SCRUM-7 describe features the practice app Toolshop really has, so their cases can be automated.

## Test management seed: `tms/seed.json`

The starting content of the mock TMS: project `SHOPQA`, four suites and six existing cases. It includes one legacy discount-code case so the publisher has an overlap to notice. The live state is in `.demo-state/tms.json`, which is created from the seed on first use and deleted by `npm run demo:reset`.

The seed holds no published cases for the demo tickets: SCRUM-12's cases reach the TMS by covering and publishing SCRUM-12, and the follow-up story SCRUM-17 then updates them.
