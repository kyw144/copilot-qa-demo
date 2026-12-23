# Pairwise (all-pairs) testing

**Use for:** several independent parameters whose full combination is too large to test — browser × device × language, country × delivery method × payment method × customer type.

Most interaction defects are triggered by a single parameter value or by a combination of two. Pairwise testing covers every pair of values at least once with a fraction of the full set.

## Procedure

1. List the parameters and their values. Apply equivalence partitioning first so each value is a meaningful class, not every possible value.
2. Write down the **constraints** — combinations that cannot happen ("store pickup only in Ukraine"). Invalid combinations must not appear in the set; test the constraint itself in a step of its own (e.g. "store pickup is not offered for Germany").
3. Generate the set: by hand for small problems, or with a pairwise tool (PICT, allpairspy, ACTS) for larger ones.
4. **Add the must-haves:** the most common real-world combination and the highest-risk ones, even if the pairs are already covered.
5. Verify: for every two parameters, every allowed pair of values appears in at least one row.

## Worked example

Parameters: Browser {Chrome, Firefox, Safari} × Device {Desktop, Mobile} × Language {EN, UK} → 12 combinations.

| # | Browser | Device | Language |
|---|---|---|---|
| 1 | Chrome | Desktop | EN |
| 2 | Chrome | Mobile | UK |
| 3 | Firefox | Desktop | UK |
| 4 | Firefox | Mobile | EN |
| 5 | Safari | Desktop | EN |
| 6 | Safari | Mobile | UK |

Six rows cover all 16 pairs (6 browser–device, 6 browser–language, 4 device–language). Each row is one step of the case for that criterion. The saving grows quickly: 4 parameters with 3 values each are 81 combinations, but 9 rows cover every pair.

## Pitfalls

- Pairwise does not replace boundary or negative tests. The pairwise rows are valid-value steps; the constraints and boundaries get steps of their own.
- Constraints change the minimum set; after removing invalid rows, re-check that every *valid* pair is still covered.
- State in the analysis that the set is pairwise, so nobody mistakes it for exhaustive coverage.
