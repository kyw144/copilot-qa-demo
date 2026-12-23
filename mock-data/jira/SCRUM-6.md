---
key: SCRUM-6
type: Story
summary: Send a message to customer support through the contact form
status: In Progress
priority: Medium
labels: [support, web]
components: [Web Contact]
reporter: Olena Kravets (Product Owner)
assignee: Taras Melnyk (Developer)
sprint: Sprint 42
storyPoints: 5
fixVersions: ["2027.1"]
created: 2026-11-19T11:15:00Z
updated: 2026-12-02T16:05:00Z
comments:
  - author: Taras Melnyk (Developer)
    created: 2026-12-02T16:05:00Z
    body: |
      Form and validation done, the attachment upload is still in progress. Expect it on staging on Monday.
---

## User story

As a customer, I want to contact support from the website so that I don't have to find an email address.

## Acceptance criteria

1. The form has first name, last name, email, subject, message and an optional attachment.
2. When signed in, first name, last name and email are prefilled and read-only.
3. Subject is a drop-down: Customer service, Webmaster, Return, Payments, Warranty, Status of my order.
4. The message must be 50 to 250 characters long. A counter shows the characters used.
5. The attachment is optional, must be a `.txt` file and at most 1 MB.
6. Every field error is shown under its field when the form is submitted, all at once.
7. After a successful submit the form is replaced by "Thanks for your message! We will contact you shortly."
