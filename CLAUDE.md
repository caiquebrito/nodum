<!-- nodum:start -->
## Knowledge Graph Context — Nodum

**Load this before each response.** Stack: **TypeScript · Node.js (ESM)** | Files: **214** | Functions: **473** | Last sync: **2026-10-09 09:46**

Analyze code with this project's structure in mind. Reference the knowledge graph when answering questions about code organization, dependencies, or implementation patterns.
<!-- nodum:end -->

## Working on this repo — durable rules

Everything below this line is never touched by `nodum sync` (it only rewrites the marker block
above), so it persists across sessions. Full detail lives in `CONTRIBUTING.md` and
`docs/development/ROADMAP.md` — this is the compressed version so it doesn't need re-deriving
every session.

### Spec-driven workflow

Every non-trivial change is a spec under `docs/development/`, moving through three folders in
order: **`refined/`** (fully designed, not yet started — write a whole planned arc here up front
so it survives a session boundary) → **`active/`** (branch created, PR open) → **`completed/`**
(merged, `## Status: done`, rewritten to describe what was actually built). `NNN` is the next
unused number across all three folders. Branch `feature/NNN-kebab-slug` from `develop`, PR title
`<Type>: <imperative sentence> (spec NNN)`, PR into `develop` (never `main` directly).

**Merge policy: merge each spec's PR as soon as `build-and-test` CI is green — don't wait for
manual approval (the repo requires 0 approvals; a green check is the actual gate per
`CONTRIBUTING.md`).** One spec, one branch, one PR, one merge, then move to the next spec. Use
`gh pr merge <n> --merge --delete-branch` after confirming `gh pr checks <n>` is green.

### Measuring whether a change actually helped

Don't guess — four real, already-built ways to check, cheapest first:

1. **Retrieval quality, no LLM, free, seconds:** `npx tsx benchmarks/retrieval/retrieval-eval.ts`
   (add `--embeddings` to also score the hybrid keyword+semantic ranker). Reports Recall@k,
   Precision@k, MRR, nDCG against `benchmarks/retrieval/golden-set.json`. This is the harness to
   run before/after any change to `packages/mcp/src/smart-context.ts`, `semantic-search.ts`, or
   `embeddings.ts` — record the before/after numbers in the spec's Success Metrics section.
   `benchmarks/retrieval/retrieval-eval.test.ts` gates a regression floor on every PR.
2. **Real session telemetry:** `nodum metrics [projectPath]` reads
   `~/.nodum/<project>/logs/metrics.jsonl` and reports per-tool call counts, latency percentiles,
   cache-hit rate, and truncation rate from actual usage.
3. **Older end-to-end benchmark, costs real API budget, manual only:** `benchmarks/harness.ts` (via
   `cd benchmarks && npm run run:sample`, needs `ANTHROPIC_API_KEY`) computes
   `tokensPerCorrectAnswer` — the project's original north-star metric — and stores it per-release under
   `benchmarks/baselines/<version>.json` so each run diffs against the prior release. Don't run
   this speculatively; `.github/workflows/benchmark-accuracy.yml` only runs when started by hand, and
   its results can't show whether nodum helps (spec 083). Use number 4 for that.

4. **Does nodum help at all?** `npm run compare` (charts: `npm run compare:report`) runs the same tasks in
   Claude Code with and without nodum (spec 083). It spends the user's own plan usage, so ask first.

**Rule:** a change to ranking/retrieval logic doesn't ship without a before/after from #1 in its
spec. A change to token cost/rendering doesn't ship without a real timing or token-count
before/after.

### Current plan

Current published release: **v2.19.1** (all five lockstep packages — `core`, `cli`, `mcp`,
`query`, `server`). 88 specs shipped, in `docs/development/completed/`. The LSP arc (071-074),
the Kotlin `expect`/`actual` arc (055/075-077), `packages/server` auth (078), cross-language
duplication research (079), the `nodum-query` install fix (081), and the local decision log (082)
are all closed — see `docs/development/ROADMAP.md`'s "✅ Shipped" section for the full account.
v2.19.0 shipped Dart/Flutter (080), the with/without comparison (083), `nodum metrics --share` (084) and
TypeScript import links (085). Next measurement: run the comparison on
the user's own repos with `npm run compare` (086), following `docs/guides/COMPARE.md`. Nodum's repo is
public: never commit another project's name, tasks or results here.
`docs/development/refined/` is empty: re-derive the next item from
`docs/development/ROADMAP.md`'s own "Next" section.
