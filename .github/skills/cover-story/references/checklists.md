# Error guessing and quality checklists

**Use for:** finding the defects requirements never mention. Go through the sections that apply to the feature. Turn the relevant items into steps of the case they belong to, or into an exploratory charter in the analysis. They don't get cases of their own, because no criterion asks for them.

## Text inputs

- empty, only spaces, leading and trailing spaces
- maximum length, maximum + 1, multi-byte characters (é, ї, emoji) at the limit
- letter case, look-alike characters (Latin `a` vs Cyrillic `а`), leading zeros
- markup and injection probes: `<script>alert(1)</script>`, `' OR '1'='1`, `{{7*7}}` — must be shown or rejected as plain text, never executed

## Numbers, money, dates

- 0, negative, decimal, very large, locale formats (`1,5` vs `1.5`)
- rounding at half cents, totals that must never go negative, caps and floors
- 29 February, month and year ends, daylight-saving changes, user vs server time zone

## Flows and state

- double-click on submit, two browser tabs, back button after completion, refresh mid-flow
- session expiry in the middle of a flow, deep link into a later step
- what happens to dependent data when earlier input changes (e.g. totals after the cart changes)

## Security (for anything touching accounts, money or personal data)

- authorisation: can user A see or change user B's data by changing an ID (IDOR)?
- account enumeration: identical responses — content *and* timing — for existing and non-existing accounts
- tokens: single use, expiry enforced on the server, invalidated when superseded, never in logs or third-party `Referer` headers
- rate limiting and lockout, including the boundary request
- sensitive data never in URLs, error messages or client-side storage

## Accessibility (WCAG 2.2 AA quick checks)

- everything works with the keyboard only; focus is visible and moves in a logical order
- every field has a visible label; errors are linked to the field and announced (`aria-live`)
- text contrast at least 4.5:1; usable at 200 % zoom and at 320 px width
- status changes (a total that updates without reload) are announced to screen readers

## Resilience and integration

- slow or failing backend: loading state, timeout message, no duplicate submission on retry
- third-party dependency down (email, payment): the user gets a clear message and nothing is half-done
