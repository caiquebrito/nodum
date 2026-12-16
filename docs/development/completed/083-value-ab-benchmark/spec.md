# 083 — With/without comparison: does nodum help Claude Code?

## Status: done

`benchmarks/ab/` runs the same tasks in Claude Code with and without nodum and compares
correctness, tokens, cost, time and turns. First pilot: 5 tasks on this repo at `79690ed`, 2 runs
per side, 20 runs, Claude Sonnet. Raw results: `benchmarks/ab/results/2026-12-16-nodum-sonnet.jsonl`.

| Mean per run | Without | With | Change |
|---|---|---|---|
| Score | 1.00 | 1.00 | 0.00 |
| Input tokens | 139,807 | 144,178 | +3% |
| Cost (API list price) | $0.097 | $0.097 | 0% |
| Seconds | 17 | 18 | +6% |

**No measurable benefit from nodum in this pilot.** What it does and doesn't show:

- **Nodum was used in 2 of the 10 runs that had it**, both on `impact-transitive`. Per-task
  differences in the other four tasks (from -30% to +9% input tokens) are not caused by nodum calls.
- **Where it was used, it cost more**: +99% input tokens and +26% cost on that task. Both runs
  began with `trace_impact` rejecting a file path ("Node not found"), since it only takes
  internal node ids.
- **Every answer was correct**, so the tasks are too easy to reveal an accuracy gain.
- **The pilot measured a broken nodum.** Spec 085 later found that none of this repo's import links
  were being detected at the time, so these numbers don't describe nodum after that fix.
- One small repo (218 files), one model, two repetitions. This can't speak for large repos.

## Goal

Produce evidence for one decision: is nodum worth using day to day?

## Why now

`benchmarks/harness.ts` was meant to answer this and can't. All 140 nightly runs had failed, as
`ANTHROPIC_API_KEY` was never added, and a key wouldn't have fixed its design: its "without" side
gets no code at all, it asks Flask questions about a four-file TypeScript project, and it scores
keywords that mostly appear in the question (`concepts` are never scored, because the dataset and
the scorer use different field names).

## Scope

- Five tasks with checkable answers: four file-list questions and one planted bug.
- A runner using the local Claude Code login, so no API key is needed.
- README corrected: it said an accuracy regression fails the build, which was never true.

## Out of scope

- Repairing or retiring `harness.ts` and its nightly workflow.
- Running in CI: it spends real usage.
- Larger repos, harder tasks and other models. These are the next things to measure.

## Design

- **Same conditions on both sides**: same prompts, model and built-in tools. The only differences are
  the nodum MCP server and the `CLAUDE.md` block `nodum sync` writes. Personal settings are not loaded.
- **Prompts never mention nodum**, so whether Claude picks it up is part of the result.
- **Answers don't come from nodum.** Expected file sets are computed with the TypeScript scanner.
  The bug fix is graded by the repo's own pre-existing test, first confirmed to fail with the bug in.
- **Isolation**: each run gets a fresh, history-free copy, and nodum gets its own `HOME`.
- **Which side runs first alternates**, so neither always benefits from a warm cache.
- A login, rate-limit or API failure stops the run instead of counting as a wrong answer.

## Acceptance criteria

- [x] One command runs the comparison and prints a per-task table.
- [x] Both missing and wrongly listed files lower the score.
- [x] The user's own `~/.nodum` is not touched.

## Test plan

`benchmarks/ab/ab.test.ts` covers answer parsing, grading and the ground-truth graph functions.
The runner was exercised by the pilot itself.

## Related

- Spec 028 and 064 — the older benchmark.
