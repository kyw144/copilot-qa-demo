---
key: SCRUM-9
type: Story
summary: Register a customer account
status: To Do
priority: High
labels: [account, web]
components: [Web Account, Identity Service]
reporter: Olena Kravets (Product Owner)
sprint: Sprint 43
storyPoints: 8
created: 2026-11-28T13:20:00Z
updated: 2026-12-03T10:45:00Z
comments:
  - author: Andrii Bondar (Developer)
    created: 2026-12-03T10:45:00Z
    body: |
      Do we check the password against a list of breached passwords? The identity service can do it, but it adds a call per registration.
---

## User story

As a new customer, I want to create an account so that I can track my orders and check out faster.

## Acceptance criteria

1. Required fields: first name, last name, date of birth, street, postal code, city, state, country, phone, email, password.
2. The customer must be at least 18 years old on the day of registration.
3. The phone number contains digits only.
4. The email must be unique; a duplicate shows "A customer with this email address already exists."
5. The password is at least 8 characters long and contains an uppercase letter, a lowercase letter, a digit and a symbol. A strength bar shows how strong it is while typing.
6. After registering, the customer lands on the sign-in page with a confirmation message.
