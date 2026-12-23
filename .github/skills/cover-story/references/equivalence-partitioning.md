# Equivalence partitioning (EP)

**Use for:** inputs or conditions whose values the system should treat the same way — ranges, formats, categories, enumerations.

## Procedure

1. For each input, list its partitions:
   - **valid** partitions — accepted values; split them further when they lead to different outcomes;
   - **invalid** partitions — rejected values; split them further when they lead to different error messages.
2. Partitions must not overlap and together must cover every possible value, including *empty* and *wrong type*.
3. Pick one representative per partition: a typical value from the middle, not from the edge (edges belong to boundary value analysis).
4. Build the **steps** of the case for that criterion:
   - valid partitions of different inputs may be combined in one step;
   - each invalid partition gets **its own** step with every other input valid. Otherwise one error can mask another.

## Worked example

Requirement: *"Gift card amount: whole euros from €10 to €500. The card is sent to the recipient's email address."*

| Input | Partition | Valid? | Representative |
|---|---|---|---|
| Amount | whole euros 10–500 | valid | 120 |
| Amount | below 10 | invalid | 5 |
| Amount | above 500 | invalid | 750 |
| Amount | not a whole number | invalid | 25.50 |
| Amount | not a number | invalid | `abc` |
| Amount | empty | invalid | *(empty)* |
| Email | well-formed address | valid | `anna@example.test` |
| Email | malformed | invalid | `anna@` |
| Email | empty | invalid | *(empty)* |

Result: one case with `behavior: mixed`: 1 valid step (120 + valid email) and 7 invalid steps, one per invalid partition. Boundary value analysis then adds 9, 10, 500 and 501 as four more steps.

## Pitfalls

- **Hidden partitions in the output.** Two inputs that look alike but produce different messages or results are different partitions.
- **Normalisation creates partitions:** case (`ABC123` vs `abc123`), surrounding spaces (` ABC123 `), Unicode look-alikes, leading zeros (`007`).
- Testing only the valid partition of each input — the invalid ones are where most defects hide.
