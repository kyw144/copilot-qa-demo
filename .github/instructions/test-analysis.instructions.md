---
name: Test analysis files
description: Structure and rules for test-design/<KEY>/analysis.md
applyTo: "test-design/**/analysis.md"
---

# Writing `test-design/<KEY>/analysis.md`

- Follow `.github/skills/cover-story/assets/analysis-template.md`: every section, in that order. How to analyse a ticket is in `.github/skills/cover-story/references/analysis.md`.
- Quote the ticket for rules and messages. Cite criteria from comments with author and date.
- Every assumption points to an open question ("see open question 2"), and every open question names the cases it affects by id ("affects <KEY>-TC-03"). The validator uses both to check that each of those cases lists the assumption.
- Use a Mermaid `stateDiagram-v2` for lifecycles and Markdown tables for decision logic: both render on GitLab and GitHub.
- Which case covers which criterion is not written here: `covers` in `test-cases.yaml` says it, and `npm run design:review -- <KEY>` shows it.
