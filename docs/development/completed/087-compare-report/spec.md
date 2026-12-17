# 087 — A page with charts for comparison results

## Status: done

`npm run compare:report` reads every comparison saved under `~/nodum-comparisons` and writes
`report.html` there: per project, a verdict, with/without charts, the cost change over time, how often
Claude used nodum, and a table of every task.

## Goal

Make "is nodum worth using?" answerable at a glance, and over time, instead of from JSON lines.

## Design

- **Local and private**: one self-contained HTML file, no network requests, no usage spent.
- **The verdict is the rule from `docs/guides/COMPARE.md`**, fixed before there were real results to
  look at. It needs 5 tasks and 10 paired runs. It gives nodum no credit when Claude used it in fewer
  than half the runs, or when the saving doesn't show on at least two thirds of the tasks.
- **A new nodum version or model starts a fresh verdict.** `npm run compare` now saves both in
  `meta.json`. Older comparisons stay in the chart over time.
- Runs without a partner, from a comparison that stopped early, are left out.

## Out of scope

- Statistical significance. With this few runs the thresholds are a guard, not a proof.
- Daily usage (`nodum metrics`): it shows whether nodum is used, not whether it helps.

## Acceptance criteria

- [x] Works in light and dark mode, and every charted value is also readable without hovering.
- [x] Project and task names are escaped.

## Test plan

`benchmarks/ab/report.test.ts` covers the verdict rule, pairing, version grouping and escaping. The
page was checked in Chrome with the 083 pilot results and simulated comparisons.

## Related

- Specs 083 and 086.
