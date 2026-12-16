# 085 — Find nodes by file path, and fix missing TypeScript import links

## Status: done

Started as a small usability fix: in the spec 083 pilot, `trace_impact` rejected a file path in both
runs that used it. Re-running that task with paths accepted exposed the real problem:
`trace_impact` answered "no files depend on this" for a file 14 others depend on.

**On this repo nodum had found 0 of 354 real import links.** TypeScript's ESM convention imports
`foo.ts` as `./foo.js`, and the resolver only looked for a literal `foo.js`. This had been so since
cross-file imports were introduced (spec 010), for every project using that convention. Everything
built on import links was wrong there: `trace_impact`, cycles, dead code, bottlenecks, architecture.

| Import links found, this repo at `79690ed` | Correct | Unexpected |
|---|---|---|
| Before | 0 of 354 | 0 |
| `./foo.js` resolves to `foo.ts`/`foo.tsx` | 269 of 354 | 0 |
| Plus re-exports and dynamic `import()` | 354 of 354 | 0 |

Expected links come from TypeScript's own scanner, not from nodum.

**Effect on the pilot's `impact-transitive` task** (Claude Sonnet; every answer correct throughout):

| | Runs | Mean input tokens | Mean cost |
|---|---|---|---|
| Without nodum | 8 | 142,923 | $0.106 |
| With nodum, import links missing | 4 | 245,682 | $0.118 |
| With nodum, import links working | 4 | 116,726 | $0.083 |

So nodum went from costing more than plain search on this task to costing somewhat less. Treat the size
of the gain as uncertain: the last two pairs, taken separately, came out at -34% and -4% tokens.
The final code was used for only the last pair. This is one task on one small repo.

## Goal

`trace_impact("src/foo.ts")` works on the first try and gives the right answer.

## Scope

1. `findNode()` in `packages/core`: accepts a node id, a file path (relative, `./`, Windows-style
   or absolute) or an exact name. A name shared by several nodes is an error listing their ids.
2. Used by `get_node`, `get_dependencies`, `get_dependents`, `trace_impact`, `find_similar_code`,
   and the CLI's `trace-impact` and `similar-code`. Tool descriptions say what is accepted.
3. `./foo.js` and `./foo.jsx` resolve to TypeScript sources, preferring them over a compiled file.
4. `export ... from`, dynamic `import()` and `import('...')` types count as imports, in TypeScript and
   (where the syntax exists) JavaScript.

## Behavior changes

- `find_similar_code`/`similar-code` report an unknown node, or one that isn't a function or method,
  as an error. They used to answer "✅ No similar code found". Two tests pinned that and were changed.
- `get_node` marks an unknown node as an error result.
- **Existing projects need one full `nodum sync`.** An incremental sync keeps unchanged files' old links.

## Out of scope

- Path aliases (`@/foo` via `tsconfig.json` `paths`) and imports between workspace packages by name
  (`@caiquebrito/nodum-core`). Both are still unresolved.
- `.mjs`/`.cjs` specifiers for `.mts`/`.cts` sources: nodum doesn't parse those files yet.
- `get_dependents` shows at most 5 entries per type, by name without a path, and `trace_impact` at
  most 10 files per hop. An agent needing the full list has to check by hand.

## Acceptance criteria

- [x] A file path gives the same answer as that file's node id.
- [x] A shared name never silently picks one.
- [x] 354 of 354 import links on this repo, none unexpected.
- [x] Retrieval eval unchanged: recall@10 0.962, mrr 0.865 before and after.

## Test plan

`find-node.test.ts` (new), plus cases in the resolver, TypeScript, JavaScript, handler and
`similar-code` tests. Full workspace suite green.

## Related

- Spec 083 — the comparison that found this. Its pilot measured nodum with these links missing.
- Spec 010 — original import resolution. Spec 065 — tool metrics.
