# Copilot CLI Session

> [!NOTE]
> - **Session ID:** `8ce9010e-df9b-494a-b250-be3b5f7f75fe`  
> - **Started:** 12/8/2026, 8:03:57 AM  
> - **Duration:** 40s  
> - **Exported:** 12/8/2026, 8:04:37 AM  

---

<sub>6s</sub>

### Warning

MCP servers: 1 still pending (jira). Open /mcp for details.

---

<sub>6s</sub>

### User

What's on me?

---

<sub>10s</sub>

### `skill`

**my-work**

<details>
<summary>Arguments</summary>

```json
{
  "skill": "my-work"
}
```

</details>

```
Skill "my-work" loaded successfully. Follow the instructions in the skill context.
```


---

<sub>15s</sub>

### `jira-searchJiraIssuesUsingJql`

<details>
<summary>Arguments</summary>

```json
{
  "jql": "assignee = currentUser() AND status != Done ORDER BY priority DESC",
  "fields": [
    "summary",
    "status",
    "issuetype",
    "priority",
    "updated",
    "issuelinks"
  ]
}
```

</details>

```
{"startAt":0,"maxResults":50,"total":8,"isLast":true,"issues":[{"id":"10013","key":"SCRUM-13","self":"https://jira.acme-shop.test/rest/api/3/issue/10013","fields":{"summary":"Reset a forgotten password via an email link","issuetype":{"name":"Story","subtask":false},"status":{"name":"Ready for QA","statusCategory":{"name":"In Progress"}},"priority":{"name":"Highest"},"updated":"2026-11-26T16:40:00Z","issuelinks":[{"id":"1301","type":{"name":"Blocks","inward":"is blocked by","outward":"blocks"},"inwardIssue":{"key":"SHOP-97","fields":{"summary":"Transactional email templates for account events","status":{"name":"Done"}}}}]}},{"id":"10012","key":"SCRUM-12","self":"https://jira.acme-shop.test/rest/api/3/issue/10012","fields":{"summary":"Apply a discount code at checkout","issuetype":{"name":"Story","subtask":false},"status":{"name":"Ready for QA","statusCategory":{"name":"In Progress"}},"priority":{"name":"High"},"updated":"2026-11-27T14:03:00Z","issuelinks":[{"id":"1201","type":{"name":"Relates","inward":"relates to","outward":"relates to"},"outwardIssue":{"id":"10014","key":"SCRUM-14","fields":{"summary":"Cart total is not recalculated when an item quantity is set to 0","status":{"name":"Ready for QA"},"issuetype":{"name":"Bug"},"priority":{"name":"High"}}}}]}},{"id":"10014","key":"SCRUM-14","self":"https://jira.acme-shop.test/rest/api/3/issue/10014","fields":{"summary":"Cart total is not recalculated when an item quantity is set to 0","issuetype":{"name":"Bug","subtask":false},"status":{"name":"Ready for QA","statusCategory":{"name":"In Progress"}},"priority":{"name":"High"},"updated":"2026-11-28T10:15:00Z","issuelinks":[{"id":"1401","type":{"name":"Relates","inward":"relates to","outward":"relates to"},"outwardIssue":{"id":"10012","key":"SCRUM-12","fields":{"summary":"Apply a discount code at checkout","status":{"name":"Ready for QA"},"issuetype":{"name":"Story"},"priority":{"name":"High"}}}}]}},{"id":"10017","key":"SCRUM-17","self":"https://jira.acme-shop.test/rest/api/3/issue/10017","fields":{"summary":"Keep a discount code when the cart drops below its minimum","issuetype":{"name":"Story","subtask":false},"status":{"name":"Ready for QA","statusCategory":{"name":"In Progress"}},"priority":{"name":"High"},"updated":"2026-12-01T11:45:00Z","issuelinks":[{"id":"1701","type":{"name":"Relates","inward":"relates to","outward":"relates to"},"outwardIssue":{"id":"10012","key":"SCRUM-12","fields":{"summary":"Apply a discount code at checkout","status":{"name":"Ready for QA"},"issuetype":{"name":"Story"},"priority":{"name":"High"}}}}]}},{"id":"10005","key":"SCRUM-5","self":"https://jira.acme-shop.test/rest/api/3/issue/10005","fields":{"summary":"Filter products by a price range","issuetype":{"name":"Story","subtask":false},"status":{"name":"In Testing","statusCategory":{"name":"In Progress"}},"priority":{"name":"Medium"},"updated":"2026-12-04T09:20:00Z","issuelinks":[]}},{"id":"10010","key":"SCRUM-10","self":"https://jira.acme-shop.test/rest/api/3/issue/10010","fields":{"summary":"Run the API smoke tests in the nightly CI pipeline","issuetype":{"name":"Task","subtask":false},"status":{"name":"In Progress","statusCategory":{"name":"In Progress"}},"priority":{"name":"Medium"},"updated":"2026-12-03T18:30:00Z","issuelinks":[]}},{"id":"10016","key":"SCRUM-16","self":"https://jira.acme-shop.test/rest/api/3/issue/10016","fields":{"summary":"Choose a delivery method and a payment method at checkout","issuetype":{"name":"Story","subtask":false},"status":{"name":"Ready for QA","statusCategory":{"name":"In Progress"}},"priority":{"name":"Medium"},"updated":"2026-11-27T12:30:00Z","issuelinks":[]}},{"id":"10007","key":"SCRUM-7","self":"https://jira.acme-shop.test/rest/api/3/issue/10007","fields":{"summary":"Sorting by \"Name (Z - A)\" puts lowercase product names at the end","issuetype":{"name":"Bug","subtask":false},"status":{"name":"To Do","statusCategory":{"name":"To Do"}},"priority":{"name":"Low"},"updated":"2026-12-04T11:30:00Z","issuelinks":[]}}],"nextPageToken":null}
```


---

<sub>15s</sub>

### `jira-atlassianUserInfo`

<details>
<summary>Arguments</summary>

```json
{}
```

</details>

```
{"account_id":"mock-account-0001","name":"Marta Hnatiuk (QA Engineer)","email":"marta.hnatiuk@acme-shop.test"}
```


---

<sub>20s</sub>

### `glob`

**test-design/\*\*/test-cases.yaml**

`"test-design/**/test-cases.yaml"`

```
No files matched the pattern.
```


---

<sub>21s</sub>

### `tms-qase_list`

<details>
<summary>Arguments</summary>

```json
{
  "entity": "case",
  "code": "SHOPQA",
  "limit": 100
}
```

</details>

```
{"entity":"case","total":0,"count":0,"offset":0,"order":"newest","next_offset":null,"items":[]}
```


---

<sub>24s</sub>

### `glob`

**test-design/\*\***

`"test-design/**"`

```
.\test-design\README.md
```


---

<sub>40s</sub>

### Copilot

Here's what's on you (Marta, QA Engineer):

| Ticket | Type | Status | Test design | TMS cases | Next step |
|---|---|---|---|---|---|
| SCRUM-13 | Story | Ready for QA | none | none | Cover it |
| SCRUM-12 | Story | Ready for QA | none | none | Cover it |
| SCRUM-14 | Bug | Ready for QA | none | none | Cover SCRUM-12 first, then come back |
| SCRUM-17 | Story | Ready for QA | none | none | Cover SCRUM-12 first, then come back |
| SCRUM-5 | Story | In Testing | none | none | Cover it |
| SCRUM-10 | Task | In Progress | — | — | Not test-case work (CI pipeline task) |
| SCRUM-16 | Story | Ready for QA | none | none | Cover it |
| SCRUM-7 | Bug | To Do | none | none | Cover it now (regression case) |

**Where I'd start:** SCRUM-13 — it's your only *Highest*-priority ticket and it's ready. After that, SCRUM-12, because it's *High* and covering it also unblocks SCRUM-14 and SCRUM-17 (both relate to its discount-code behaviour, and no cases exist yet).

Nothing was blocked from being read — there are simply no designs in `test-design/` and no cases in the TMS yet.

Which ticket should I cover first?

---

<sub>Generated by [GitHub Copilot CLI](https://github.com/features/copilot/cli)</sub>
