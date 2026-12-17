# @caiquebrito/nodum-cli

## 2.19.2

### Patch Changes

- c1fac15: Internal cleanup of a code comment and test, with no change in behavior. First release from the recreated GitHub repository.
- Updated dependencies [c1fac15]
  - @caiquebrito/nodum-core@2.19.2
  - @caiquebrito/nodum-server@2.19.2

## 2.19.1

### Patch Changes

- a21aa25: Packages now link to their source repository on npm, and releases are set up for npm trusted publishing, which adds a verifiable record of the workflow that built each version.
- Updated dependencies [a21aa25]
  - @caiquebrito/nodum-core@2.19.1
  - @caiquebrito/nodum-server@2.19.1

## 2.19.0

### Minor Changes

- 742469d: Dart/Flutter support (spec 080): `.dart` files are now parsed for classes, mixins, enums, extensions, functions, methods, complexity, duplicate signals and same-file `calls`. `package:` imports resolve through each package's own `pubspec.yaml`, including across packages in a monorepo; `dart:` and pub dependencies are left unresolved. Custom parsers can implement the new optional `Parser.loadImportContext()` to pass project-level configuration to `resolveImport()`.
- 7381ea4: `nodum metrics --share` (spec 084) prints a usage summary across all projects that is safe to post publicly: per-tool call counts, speed and success rates, with no query text, project names, paths or dates. Nodum sends nothing itself. Also fixes `nodum metrics`, whose cache-hit and truncation rates could only show 100% or nothing.
- 26c3922: Fix missing import links in TypeScript projects (spec 085). Imports written as `./foo.js` for a `foo.ts` source, re-exports (`export ... from`) and dynamic `import()` are now detected; before, projects using the `.js` style had no import links at all, so `trace_impact`, cycles, dead code and bottlenecks were wrong for them. **Run a full `nodum sync` once after upgrading.** Tools and commands that took only a node ID now also accept a file path or a name, and `find_similar_code` reports an unknown node as an error instead of "no similar code found".

### Patch Changes

- Updated dependencies [742469d]
- Updated dependencies [7381ea4]
- Updated dependencies [26c3922]
  - @caiquebrito/nodum-core@2.19.0
  - @caiquebrito/nodum-server@2.19.0

## 2.18.0

### Minor Changes

- d2ea1b1: New local, fully offline decision log for cheap cross-session memory (spec 082): `nodum note "<message>"` appends a timestamped entry to `<project>/memory/DECISIONS.md` (capped at the most recent 50) and surfaces only the single latest entry into the project's `CLAUDE.md`, independent of `nodum sync`'s existing sync-stats block. `nodum notes [--limit N]` reads back recent entries. Two new MCP tools, `add_note`/`get_notes`, give an agent the same round trip mid-session without shelling out to the CLI.

### Patch Changes

- 98e03bc: `nodum serve` now requires a token on `/api/*` requests when bound beyond loopback (`NODUM_HOST=0.0.0.0` or a LAN IP). A single token is generated once per data directory (`~/.nodum/server-token`), printed on start along with a ready-to-open `?token=...` URL, and checked via `Authorization: Bearer <token>` or `?token=` using a constant-time comparison. Loopback binds (the default) are completely unaffected — no token is generated and no credential is required, matching today's behavior exactly.
- Updated dependencies [d2ea1b1]
- Updated dependencies [98e03bc]
  - @caiquebrito/nodum-core@2.18.0
  - @caiquebrito/nodum-server@2.18.0

## 2.17.3

### Patch Changes

- Updated dependencies [d85dce9]
  - @caiquebrito/nodum-core@2.17.3
  - @caiquebrito/nodum-server@2.17.3

## 2.17.2

### Patch Changes

- Updated dependencies [61d75f4]
  - @caiquebrito/nodum-core@2.17.2
  - @caiquebrito/nodum-server@2.17.2

## 2.17.1

### Patch Changes

- 1de5d9f: Dead-code detection no longer flags scripts that are only ever invoked as a CI/shell subprocess (e.g. a Python script called from `bitrise.yml`/GitHub Actions/a wrapper `.sh`) as unreachable. New `findCiInvokedFiles` scans `.yml`/`.yaml`/`.sh` files for script-path tokens and resolves them against the graph, the same way `findManifestEntryFiles` already does for `AndroidManifest.xml` — wired into the CLI `dead-code` command and MCP's `suggest_refactoring`.
- 96bb981: Add `nodum metrics [projectPath] [--json]`, reading back `~/.nodum/<project>/logs/metrics.jsonl` (written by every MCP tool call since spec 025, previously write-only) and reporting per-tool call counts, success rate, p50/p95 duration, mean approx tokens, cache-hit rate, and truncation rate. `ToolCallMetric` gains optional `query`/`resultNodeCount`/`cacheHit`/`budgetApplied`/`truncated` fields, populated by the MCP server's `withMetrics` wrapper.
- Updated dependencies [20004e9]
- Updated dependencies [1de5d9f]
- Updated dependencies [41be22f]
- Updated dependencies [96bb981]
  - @caiquebrito/nodum-core@2.17.1
  - @caiquebrito/nodum-server@2.17.1

## 2.17.0

### Patch Changes

- fc837f6: Fixes dead-code/duplication/cycle/bottleneck false positives found in a real-world Kotlin/Android accuracy audit (~13-40% precision on that codebase before this fix):

  - **dead-code**: Kotlin same-package/no-import symbol resolution (new `referencedIdentifiers`/`declaredTopLevelNames` fields on file nodes) and AndroidManifest.xml entry-point awareness (new `android-manifest.ts`, exported as `findManifestEntryFiles`/`parseManifestEntryPoints`), wired into the CLI `dead-code` command and MCP's `suggest_refactoring` (new `SuggestRefactoringOptions.deadCodeEntryPatterns`).
  - **cycles**: a specifier resolving back to its own file no longer emits a self-import edge, fixing a Kotlin companion-object import (`import Foo.Companion.x` inside `Foo.kt` itself) being reported as a circular import.
  - **duplication**: suggestions from `suggestRefactoring` now name the actual duplicated symbol instead of a generic count; `detectDuplicates` suppresses a group when its members already delegate to a shared helper call (that's reuse, not duplication).
  - **bottlenecks**: `Bottleneck` gains a `risk: 'high' | 'foundational' | 'complex' | 'low'` classification so a low-complexity, high-fan-in shared type (e.g. a `Result` monad) isn't reported the same as a genuine complex chokepoint; surfaced in both the CLI and MCP output.

- Updated dependencies [fc837f6]
  - @caiquebrito/nodum-core@2.17.0
  - @caiquebrito/nodum-server@2.17.0

## 2.16.0

### Minor Changes

- 3ef9c1c: Fixes the real Node `v25.9.0` crash (`Fatal process out of memory: Zone`) that has affected very large project syncs since spec 055 (v2.12.0). Root-caused via a real native stack trace to a genuine bug in V8's Turboshaft WASM optimizing compiler when compiling a tree-sitter grammar module — confirmed by elimination against real, measured V8 flags. `--liftoff-only` (forcing baseline-only WASM compilation) avoids it entirely; since neither `NODE_OPTIONS` nor a runtime `v8.setFlagsFromString()` call can apply this flag (both verified not to work), `nodum` and `nodum-mcp` now transparently re-exec themselves with it. Real check: the exact real ~21,447-file KMP project that crashed in ~3 seconds now completes end to end with zero manual flags — 246,186 dependencies, matching every prior successful run exactly.

### Patch Changes

- Updated dependencies [3ef9c1c]
  - @caiquebrito/nodum-core@2.16.0
  - @caiquebrito/nodum-server@2.16.0

## 2.15.0

### Patch Changes

- Updated dependencies [deb21f3]
  - @caiquebrito/nodum-core@2.15.0
  - @caiquebrito/nodum-server@2.15.0

## 2.14.0

### Minor Changes

- 674cb57: `nodum sync` failures now print the real underlying stack trace, not just a message — the wrapped error's `.stack` now includes the original error's stack (prefixed `Caused by:`), and the CLI's `sync` command prints it. Directly unblocks investigating the "Maximum call stack size exceeded" bug found in spec 056 without needing another expensive real-project sync just to see where it happened.

### Patch Changes

- @caiquebrito/nodum-core@2.14.0
- @caiquebrito/nodum-server@2.14.0

## 2.13.0

### Patch Changes

- Updated dependencies [61d00ca]
  - @caiquebrito/nodum-core@2.13.0
  - @caiquebrito/nodum-server@2.13.0

## 2.12.0

### Patch Changes

- Updated dependencies [d949b11]
- Updated dependencies [32b7093]
  - @caiquebrito/nodum-core@2.12.0
  - @caiquebrito/nodum-server@2.12.0

## 2.11.0

### Minor Changes

- 31d9c86: Adds all-pairs near-duplicate grouping across a whole project: `nodum duplicates --fuzzy` and a new `near-duplication` category in `suggest_refactoring`. Groups are quasi-cliques (every member pairwise-similar to every other member above the threshold), not transitively-chained — real-scale verification found single-linkage transitive closure merges thousands of unrelated functions into one meaningless group on a large real project.

  Third of three specs in the v2.11.0 batch.

### Patch Changes

- Updated dependencies [97f89ab]
- Updated dependencies [31d9c86]
  - @caiquebrito/nodum-core@2.11.0
  - @caiquebrito/nodum-server@2.11.0

## 2.10.0

### Minor Changes

- 200cc79: `find_similar_code`/`nodum similar-code` is now genuinely fuzzy — previously it only matched exact structural duplicates (byte-for-byte identical normalized token streams). It now also finds near-duplicates (the same logic with a branch added, a minor refactor) via a new MinHash-style similarity signature computed at parse time across all 8 supported languages, with no new dependency. Exact matches still take precedence and are unaffected.

  New `Node.similaritySignature` field (additive, alongside the existing `duplicateHash`). CLI gains `--threshold`/`--limit` flags; MCP's `find_similar_code` gains an optional `threshold` parameter. The default threshold (0.65) was calibrated against real code, not asserted — see spec 048's spec doc for the calibration data.

  Third of four specs in the v2.10.0 batch.

### Patch Changes

- a68164b: Fixes a real path-traversal vulnerability in the `nodum serve` HTTP API: a URL-encoded `..%2F` project name could read `graph.json` files outside the intended `~/.nodum` data directory. Also fixes `nodum serve` binding to all network interfaces (`0.0.0.0`) by default with no authentication — it now binds to `127.0.0.1` by default; set `NODUM_HOST` to opt into a wider bind (a warning is printed when you do).

  Also fixes a viewer bug where a project name containing `+`, a space, or non-ASCII characters wasn't URL-encoded in one of its fetch calls.

  Second of four specs in the v2.10.0 batch.

- Updated dependencies [edbdbce]
- Updated dependencies [200cc79]
- Updated dependencies [a68164b]
  - @caiquebrito/nodum-core@2.10.0
  - @caiquebrito/nodum-server@2.10.0

## 2.9.0

### Minor Changes

- 88c2842: Adds cognitive complexity (SonarSource-inspired) as a second complexity metric alongside the existing cyclomatic (McCabe) one, across all 8 supported languages — nesting-depth-aware, so a deeply-nested `if` costs more than the same count of sequential `if`s, unlike cyclomatic complexity. New `Node.cognitiveComplexity` field, set alongside the existing `complexity` field, never replacing it.

  `rankByComplexity` gains an optional `metric: 'cyclomatic' | 'cognitive'` (defaults to `'cyclomatic'`, unchanged behavior); CLI's `nodum complexity` gains a `--cognitive` flag. `find_bottlenecks`/`suggest_refactoring` are unchanged — both keep using cyclomatic complexity by default.

  Third and final spec in the v2.9.0 batch (Go parser, Kotlin tree-sitter migration, cognitive complexity).

### Patch Changes

- Updated dependencies [88c2842]
- Updated dependencies [9864c49]
- Updated dependencies [1a65311]
  - @caiquebrito/nodum-core@2.9.0
  - @caiquebrito/nodum-server@2.9.0

## 2.8.0

### Minor Changes

- 4134bf4: File discovery (`discoverFiles`/`discoverChangedFiles`) now reads/hashes files with bounded concurrency instead of sequentially — a real wall-clock win on larger projects, with byte-identical output (verified against a frozen real-project snapshot, including cluster assignment).

  Adds file-size and file-count sync guardrails, configurable via `.nodumrc.json`: `maxFileSizeBytes` (default 2 MB) excludes an oversized file individually with a warning rather than reading/parsing it; `maxFilesWarning` (default 20,000) warns once a project's file count crosses the threshold, without truncating the sync. Warnings surface through the CLI (`console.warn`) and the MCP server's `sync_project` response text.

  Also fixes a latent tree-sitter parser safety issue: `TreeSitterParser` no longer memoizes a single shared `TSParser` per instance for its whole lifetime — each parse now gets its own `TSParser` bound to the already-shared, genuinely-immutable `Language`, matching what the underlying grammar loader was already doing correctly. WASM-allocated parse trees are now freed (`tree.delete()`) once node/edge extraction completes, across all 5 tree-sitter-backed languages (Python, Java, JavaScript, Swift, Objective-C).

  Third and final spec in the v2.8.0 "adaptive context budgeting" batch.

### Patch Changes

- Updated dependencies [4134bf4]
  - @caiquebrito/nodum-core@2.8.0
  - @caiquebrito/nodum-server@2.8.0

## 2.7.0

### Patch Changes

- Updated dependencies [e9ad9fc]
- Updated dependencies [e129d4f]
- Updated dependencies [9b97d6f]
- Updated dependencies [384a549]
- Updated dependencies [265c38e]
- Updated dependencies [5397b91]
- Updated dependencies [f2de187]
- Updated dependencies [7a8d6b4]
- Updated dependencies [0d550d5]
- Updated dependencies [afa1ed2]
  - @caiquebrito/nodum-core@2.7.0
  - @caiquebrito/nodum-server@2.7.0

## 2.6.0

### Patch Changes

- Updated dependencies [fb2299d]
- Updated dependencies [fb2299d]
- Updated dependencies [fb2299d]
- Updated dependencies [fb2299d]
- Updated dependencies [fb2299d]
- Updated dependencies [fb2299d]
  - @caiquebrito/nodum-core@2.6.0
  - @caiquebrito/nodum-server@2.6.0

## 2.5.0

### Patch Changes

- Updated dependencies [95fd195]
- Updated dependencies [902037f]
  - @caiquebrito/nodum-core@2.5.0
  - @caiquebrito/nodum-server@2.5.0

## 2.4.0

### Minor Changes

- 30af362: `nodum sync`/`nodum init` and the MCP server now check npm once a day for a newer published version and print a one-line update notice to stderr if you're behind — set `NODUM_NO_UPDATE_CHECK=1` (or `CI=true`) to disable. Also fixes both the CLI's `--version` and the MCP server's reported version, which were hardcoded to a stale `1.0.0` placeholder instead of their real published versions.

### Patch Changes

- Updated dependencies [30af362]
  - @caiquebrito/nodum-core@2.4.0

## 2.3.0

### Minor Changes

- d869063: `nodum architecture [projectPath] [--json] [--rule <from>:<to>]` — detect `imports` edges that violate declared layer rules (e.g. `ui:repo` disallows the `ui` group importing the `repo` group), using each node's existing group classification. Deny-list only, opt-in, with `*` wildcard support. Persist rules via `nodum config --set-architecture-rules <from>:<to>,...`, stored in `.nodumrc.json` under a new `architecture.rules` key. `detectArchitectureViolations()`/`loadArchitectureConfig()`/`saveArchitectureConfig()` are exported from `nodum-core` for reuse.

  Also fixes a latent bug in `saveScanConfig`: it previously round-tripped through only its own typed fields, silently deleting any other top-level key in `.nodumrc.json` (like the new `architecture` key) on the next `--set-include`/`--set-exclude`. It now merges into the raw JSON instead.

- b0ce5cf: Real `.gitignore` support (the `ignore` package was a dependency this whole time but never wired up) and `.nodumrc.json` include/exclude patterns via a new `nodum config` command. Also fixes `.go`/`.rs`/`.rb` extensions being discovered and counted in sync stats despite having no parser — the supported-extension list is now derived from the registered parsers themselves instead of a separately-maintained hardcoded list, so this can't drift again. Excluded directories now stop the file walk from recursing into them entirely, not just filter their contents afterward.
- ddbafe2: `nodum diff <a> <b> [--json]` — compare two graph snapshots (file paths, e.g. from `nodum export --format json`, or synced project names) and report added/removed/changed nodes, added/removed edges, and stat deltas. `diffGraphs()` is exported from `nodum-core` for reuse. Deliberately excludes `clusterId` (positional, renumbered every sync) and `embedding` (MCP-only enrichment) from change detection to avoid noisy false positives.
- e1ec292: `nodum export [projectPath] --format <json|graphml|csv> [--output <path>]` — export an already-synced project's graph for use in other tools. JSON export strips the `embedding` vectors (meaningless outside nodum's own semantic search). GraphML is real, importable GraphML for tools like Gephi/yEd/Cytoscape. CSV writes a `nodes.csv`/`edges.csv` pair with proper quote/comma escaping. Errors clearly if the project hasn't been synced yet, rather than silently syncing as a side effect.
- e7cee8a: `nodum init [projectPath]` — interactive setup wizard: offers to run the initial sync and to wire up `.mcp.json` for Claude Code. When setting up `.mcp.json`, automatically resolves absolute paths for `node`/`nodum-mcp` (the same manual `which` steps documented in the README's troubleshooting section), and merges into any existing `.mcp.json` rather than overwriting it. Fails fast with a clear message in non-interactive contexts (CI, piped input) instead of hanging.
- 878f510: `nodum watch [projectPath]` — watches a project and automatically runs an incremental sync on file changes (debounced, default 500ms, configurable via `--debounce`). Reuses the same `.gitignore`/`.nodumrc.json` rules as `nodum sync`/`nodum config`. Exports `IGNORED_DIRS` from `nodum-core` so watch mode can skip watching `node_modules`, `.git`, etc. at the filesystem level.
- 8273296: `nodum duplicates [projectPath] [--json]` — finds functions/methods that are structurally near-identical (same control-flow shape, robust to variable renaming and literal-value changes), computed at parse time as a new optional `Node.duplicateHash` field. TypeScript is normalized precisely via its real AST; JavaScript/Kotlin/Java use a new shared regex-based tokenizer built on spec 014's brace-body extraction. A 20-token minimum avoids flooding output with trivial one-liner "duplicates." `detectDuplicates()` is exported from `nodum-core` for reuse. Scoped to Type-2-style exact-structural matching within a single language — Type-3 (near-matches with inserted/deleted statements) and cross-language matching are both out of scope.
- 050e677: `nodum complexity [projectPath] [--json] [--threshold N]` — ranks functions/methods by cyclomatic complexity (McCabe), computed at parse time and stored as a new optional `Node.complexity` field. TypeScript is computed precisely from its real AST; JavaScript/Kotlin/Java use a new shared brace-matching body-extraction helper plus regex-based decision-point counting (deliberately excluding ternary for these three languages — a false-positive risk in Kotlin's nullable-type syntax). Python and cognitive complexity are both out of scope for now. `rankByComplexity()` is exported from `nodum-core` for reuse.

  Also fixes a real pre-existing bug in the Java parser's method-detection regex, caught while verifying this spec against real code: `} else if (...)` was mis-parsed as a method declaration named `if`.

- c6bcd9f: `nodum dead-code [projectPath] [--json] [--entry <patterns>]` — find files no other tracked file imports, as candidates for dead-code review (not a definitive verdict — a real entry point wired up outside the parsed import graph looks identical to an orphan). Excludes test-group files and files matching a built-in entry-point-name heuristic (`index.*`, `main.*`, `*.config.*`, etc.), extensible via `--entry` for framework-specific routing conventions. `detectUnreachableFiles()` is exported from `nodum-core` for reuse. Scoped to file-level reachability only — the graph has no call/reference edges yet, so symbol-level (unused function/class) detection isn't feasible today.
- c288b9c: `nodum cycles [projectPath] [--json]` — detect circular imports in a synced project. Uses Tarjan's SCC algorithm over `imports`-relation edges to find strongly-connected components of file nodes, reporting one representative cycle chain per component (not every elementary cycle, which is combinatorially expensive on tangled real codebases). `detectCycles()` is exported from `nodum-core` for reuse.
- 4fe1527: `nodum sync --incremental` now actually skips re-reading and re-parsing files that haven't changed since the last sync, using the `graph/files.json` manifest — `discoverChangedFiles()` stat-checks every file first and only reads/hashes ones that look different, and `generateGraph()` evicts and re-parses only the changed set instead of doing a full rescan. Falls back silently to a full sync if there's no previous sync to diff against. Non-incremental `nodum sync` is unchanged.
- 7d502bf: New `explain_architecture` MCP tool and companion `nodum explain-architecture [projectPath] [--json]` CLI command: auto-generates an architecture overview — which layers (groups) exist, aggregate `imports` counts between every layer pair (including self-pairs), and any violations of the project's declared architecture rules (spec 013's `detectArchitectureViolations`, reused directly). The MCP tool automatically loads a project's `.nodumrc.json` rules via the existing `projects.json` index. `explainArchitecture()` is exported from `nodum-core` for reuse.
- 98a0fe6: New `find_bottlenecks` MCP tool and companion `nodum bottlenecks [projectPath] [--json] [--limit N]` CLI command: ranks files by a composite bottleneck score combining code complexity (spec 014) with how many other files transitively depend on them (spec 016's `traceImpact`). A highly complex file nobody depends on ranks lower than a moderately complex one many files import — `score = maxComplexity × (1 + dependentCount)`. Both raw components are returned alongside the score for auditability. `findBottlenecks()` is exported from `nodum-core` for reuse; composes existing analyzers rather than adding new graph-traversal logic.
- bb1838d: New `find_similar_code` MCP tool and companion `nodum similar-code <projectPath> <nodeId> [--json]` CLI command: finds other functions/methods structurally near-identical to a given node. A thin, node-scoped lookup on top of spec 015's `detectDuplicates` (reused directly, not re-implemented) — "what's similar to this" rather than a global duplication report. `findSimilarCode()` is exported from `nodum-core` for reuse.
- 595cfe1: New `suggest_refactoring` MCP tool and companion `nodum suggest-refactoring [projectPath] [--json] [--complexity-threshold N]` CLI command: a capstone synthesis of every analysis capability shipped in this series — circular imports (011), dead files (012), architecture-rule violations (013), overly complex functions (014, default threshold 10), and duplicated code (015) — into one unified suggestion feed, grouped in a fixed category order. Zero new detection logic; pure composition of existing analyzers, reused directly. `suggestRefactoring()` is exported from `nodum-core` for reuse.

  This closes out the v2.1.0 "Advanced Graph Analysis" and "MCP Enhancements" roadmap sections (specs 010–020).

- fe1b080: New `trace_impact` MCP tool and companion `nodum trace-impact <projectPath> <nodeId> [--max-depth N] [--json]` CLI command: shows every file transitively affected by changing a given file/function/class — the cascade of changes if you modify X. Walks incoming `imports` edges via BFS, cycle-safe, resolving function/method/class nodes to their owning file first (the graph has no call/reference edges, so per-function impact within an affected file isn't determined — only which files transitively depend on it). `traceImpact()` is exported from `nodum-core` for reuse. Distinct from the existing `get_dependents` tool, which is one-hop only.

### Patch Changes

- Updated dependencies [d869063]
- Updated dependencies [b0ce5cf]
- Updated dependencies [ddbafe2]
- Updated dependencies [878f510]
- Updated dependencies [8273296]
- Updated dependencies [050e677]
- Updated dependencies [c6bcd9f]
- Updated dependencies [c288b9c]
- Updated dependencies [1a8580d]
- Updated dependencies [4fe1527]
- Updated dependencies [7d502bf]
- Updated dependencies [98a0fe6]
- Updated dependencies [bb1838d]
- Updated dependencies [595cfe1]
- Updated dependencies [fe1b080]
  - @caiquebrito/nodum-core@2.3.0

## 2.2.1

### Patch Changes

- 3395e22: Bump minimum supported Node.js version to 18 (Node 16 is end-of-life).
- Updated dependencies [3395e22]
- Updated dependencies [b32a4c0]
  - @caiquebrito/nodum-core@2.2.2
  - @caiquebrito/nodum-server@2.0.3
