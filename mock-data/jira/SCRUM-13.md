---
key: SCRUM-13
type: Story
summary: Reset a forgotten password via an email link
status: Ready for QA
priority: Highest
labels: [account, security, web]
components: [Identity Service, Web Account]
reporter: Olena Kravets (Product Owner)
assignee: Marta Hnatiuk (QA Engineer)
sprint: Sprint 42
storyPoints: 8
fixVersions: ["2027.1"]
created: 2026-11-12T11:20:00Z
updated: 2026-11-26T16:40:00Z
links:
  - type: is blocked by
    key: SHOP-97
    summary: Transactional email templates for account events
    status: Done
comments:
  - author: Ihor Savchuk (Security Champion)
    created: 2026-11-14T09:02:00Z
    body: |
      Security requirements for this story (agreed with the team, part of the Definition of Done):
      - reset tokens are at least 128 bits of randomness and are stored hashed, never in plain text;
      - the reset page sets `Referrer-Policy: no-referrer` so the token cannot leak to third parties;
      - responses for existing and non-existing accounts must not differ in content OR in noticeable response time.
  - author: Andrii Bondar (Developer)
    created: 2026-11-26T16:40:00Z
    body: |
      Deployed to staging. Emails go to the Mailpit inbox at https://mail.staging.acme-shop.test — use it to read reset emails while testing.
---

## User story

As a **registered customer who forgot my password**, I want to **reset it with a link sent to my email** so that **I can get back into my account without contacting support**.

## Acceptance criteria

1. The sign-in page has a **Forgot password?** link that opens a form with a single **Email** field.
2. After any syntactically valid email address is submitted, the page shows *"If an account exists for this email, we've sent a password reset link."* — the same message whether or not an account exists.
3. For an existing account, an email with a reset link is delivered within 1 minute. The link can be used **only once**.
4. A reset link **expires 30 minutes** after it was issued. Opening an expired link shows *"This link has expired"* and a button to request a new one.
5. Requesting a new link **invalidates all previously issued links** for that account.
6. The new password must be **10–64 characters** long, contain at least **one letter and one digit**, and must differ from the current password. Rule violations are shown inline next to the field.
7. After a successful reset, **all active sessions** of the account are signed out, the user is signed in on the current device, and a *"Your password was changed"* email is sent.
8. At most **5 reset requests per email address per hour** are accepted. Further requests show the same message as in AC 2 but send no email.

## Out of scope

- Reset via SMS.
- Account recovery when the customer no longer has access to the mailbox (handled by support).
