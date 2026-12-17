# Nodum — Knowledge Graphs for Your Code

> A local knowledge graph that helps Claude AI understand your entire codebase. No cloud, no API keys, no subscriptions.

![npm](https://img.shields.io/npm/v/@caiquebrito/nodum-cli?style=flat-square&color=58a6ff)
![TypeScript](https://img.shields.io/badge/TypeScript-5.3+-3178c6?style=flat-square)
![Node.js](https://img.shields.io/badge/Node.js-16+-339933?style=flat-square)
![License](https://img.shields.io/badge/license-MIT-bc8cff?style=flat-square)
![Open Source](https://img.shields.io/badge/open%20source-MIT-ff9f1a?style=flat-square)
![Made in Brazil](https://img.shields.io/badge/made%20in-Brazil%20🇧🇷-009c3b?style=flat-square)

---

## The Problem

Claude is smart, but it starts fresh each session. You describe your architecture, paste file paths, re-explain dependencies. Every conversation, you're explaining the same things.

The `CLAUDE.md` trick helps, but it's manual, gets outdated, and doesn't capture relationships.

**What if Claude understood your entire codebase automatically?**

---

## The Solution

**Nodum builds a knowledge graph of your code** and feeds it to Claude via MCP (Model Context Protocol).

One command:
```bash
nodum sync
```

Then Claude understands:
- All your files, functions, and classes
- Every dependency and relationship
- Your project structure
- Your technology stack

**Better answers. Fewer tokens. No hallucinations.**

---

## Quick Start

### 1. Install

```bash
npm install -g @caiquebrito/nodum-cli @caiquebrito/nodum-mcp
```

#### Troubleshooting: `zsh: command not found: nodum` / `permission denied: nodum`

npm's global bin directory isn't always on your `PATH` by default (common on locked-down
corporate machines). Check where npm put it, and make sure that directory is on `PATH`:

```bash
npm prefix -g                          # e.g. /opt/homebrew or /usr/local
ls "$(npm prefix -g)/bin" | grep nodum # should list nodum and nodum-mcp
echo $PATH                             # does it include the bin dir above?
```

If the bin dir is missing from `$PATH`, add it to your shell profile (`~/.zshrc`):

```bash
export PATH="$(npm prefix -g)/bin:$PATH"
```

Then open a new terminal (or `source ~/.zshrc`) and try `nodum sync` again.

### 2. Sync Your Project

```bash
cd ~/my-project
nodum sync
```

Scans your project and creates a knowledge graph at `~/.nodum/my-project/`.

### 3. Configure Claude Code

Claude Code reads MCP servers from a `.mcp.json` file in your project root, or from its own user config — **not** from `settings.json` (the `mcpServers` field there is silently ignored). Pick one:

**Option A: `claude mcp add`** (recommended — handles PATH for you)

```bash
claude mcp add nodum -- nodum-mcp
```

Restart Claude Code, then run `/mcp` to confirm `nodum` is connected.

**Option B: `.mcp.json` in your project root**

Create a `.mcp.json` file at the root of the project you want indexed:

```json
{
  "mcpServers": {
    "nodum": {
      "command": "nodum-mcp"
    }
  }
}
```

When Claude Code opens in that directory it will prompt you to trust the server — accept it, then it appears in `/mcp`.

#### Troubleshooting: "command not found" / server won't connect

Claude Code spawns the MCP server **without your shell's full `PATH`**, so it may not find the global npm bin. Point the config at absolute paths instead. Find them with:

```bash
which node        # e.g. /opt/homebrew/bin/node
which nodum-mcp   # e.g. /opt/homebrew/bin/nodum-mcp
```

Then in `.mcp.json`, launch node directly with the script path:

```json
{
  "mcpServers": {
    "nodum": {
      "command": "/opt/homebrew/bin/node",
      "args": ["/opt/homebrew/bin/nodum-mcp"]
    }
  }
}
```

### 4. Use Claude

```
Claude: "What's the auth flow in this project?"

Claude now understands your entire codebase structure 
and can give accurate, context-aware answers. ✨
```

---

## What Nodum Does

### 📊 Scans Your Code
- **TypeScript** (.ts, .tsx) — via the TypeScript compiler API (real resolved-type data)
- **Python, Java, JavaScript, Swift, Objective-C, Go, Kotlin, Dart** (.py, .java, .js/.jsx, .swift, .m/.h, .go, .kt, .dart) — via [tree-sitter](https://tree-sitter.github.io/tree-sitter/) (real AST, not regex)

Extracts: files, functions, classes, interfaces, methods, imports, and same-file `calls` edges

### 🧠 Builds a Knowledge Graph
```
Files ──imports──> Files
  ├─ Functions ──calls──> Functions   (same-file, bare calls — e.g. foo())
  ├─ Methods ──calls──> Methods       (same-file, bare calls only — not this.x())
  ├─ Classes ──extends──> Classes
  └─ Interfaces ──implements──> Interfaces
```

Stored at `~/.nodum/projectname/graph/graph.json`

### 🤖 Claude Integration via MCP
16 tools Claude can use:
- `sync_project` — Scan a project
- `get_graph` — Fetch the knowledge graph
- `search_graph` — Find functions/classes/files with semantic search (v2.0)
- `get_node` — Details about a code element
- `get_dependencies` — What does X depend on?
- `get_dependents` — What depends on X (one hop)?
- `analyze_file` — Deep dive into a file
- `expand_cluster` — Explore grouped code regions (v2.0)
- `project_status` — List all synced projects
- `trace_impact` — Show the full transitive cascade of changes if you modify X (v2.1)
- `find_bottlenecks` — Rank files by complexity × how many files depend on them (v2.1)
- `explain_architecture` — Auto-generate a layer/dependency overview + rule violations (v2.1)
- `find_similar_code` — Find structurally near-identical functions to a given node (v2.1)
- `suggest_refactoring` — Unified suggestions: cycles, dead code, violations, complexity, duplication (v2.1)
- `add_note` — Record a short, timestamped note in a local, cross-session decision log (spec 082)
- `get_notes` — Read back a project's recent decision-log entries (spec 082)

### 🎨 3D Visualization
View your code as an interactive 3D graph:

```bash
nodum serve
```

Opens `http://localhost:7842/` — orbit, zoom, click nodes, explore connections.

---

## Features

### CLI Commands

```bash
# Sync from current directory (or specify path)
nodum sync                    # Uses current directory
nodum sync /path/to/project   # Or explicit path
nodum sync --incremental      # Only re-parse changed files (v2.1)
nodum watch                   # Auto-sync on file changes (v2.1)
nodum init                    # Interactive setup: sync + Claude Code integration

# Configuration
nodum config                                     # Show scan config
nodum config --set-include "src/**"              # Include patterns
nodum config --set-exclude "**/*.gen.ts"         # Exclude patterns
nodum config --set-architecture-rules "ui:repo"  # Declare layer rules (v2.1)

# Graph analysis (v2.1)
nodum cycles                       # Detect circular imports
nodum dead-code                    # Find files nothing imports
nodum architecture                 # Check for architecture-rule violations
nodum complexity                   # Rank functions by cyclomatic complexity
nodum duplicates                   # Find structurally duplicated code
nodum trace-impact <path> <node>   # Cascade of changes if you modify a node
nodum bottlenecks                  # Complexity x dependents composite ranking
nodum explain-architecture         # Layer/dependency overview + violations
nodum similar-code <path> <node>   # Structurally near-identical code to a node
nodum suggest-refactoring          # Unified suggestions from all of the above

# Export & diff
nodum export --format graphml   # JSON, GraphML, or CSV
nodum diff <a> <b>              # Compare two graph snapshots

# View 3D graph
nodum serve

# Check synced projects
nodum status

# MCP tool call telemetry (spec 065)
nodum metrics                   # Calls, latency, cache hits, truncation per tool
nodum metrics --share           # Summary that is safe to post publicly (nothing is sent)

# Local, cross-session decision log (spec 082) -- survives a lost/cleared session
nodum note "<message>"          # Record a short, timestamped note
nodum notes --limit 10          # Read back recent notes (default limit: 10)
```

### Data Storage

Everything local, nothing uploaded:

```
~/.nodum/
├── projects.json              # Index of all projects
└── my-project/
    ├── graph/graph.json      # Knowledge graph
    ├── memory/
    │   ├── SUMMARY.md         # Project summary (auto-generated)
    │   └── DECISIONS.md       # Local decision log (spec 082) -- capped at 50 entries
    └── logs/
        ├── activity.md
        └── YYYY-MM-DD.md     # Daily sync logs
```

**Sharing usage data is optional and manual.** `nodum metrics --share` prints a short summary: nodum
and Node version, operating system, number of active days, rough project count and size, and per-tool
call counts, speed, success rate and response size. It never includes code, search text, project
names, file paths, dates or usernames, and nodum doesn't send it anywhere. If you choose to post it,
the GitHub issue is public and shows your username.

### Claude Integration Features

- ✅ Automatic context on every response
- ✅ No manual context pasting
- ✅ Real-time graph access
- ✅ Search across entire codebase
- ✅ Dependency analysis
- ✅ Impact assessment (what breaks if I change X?)
- ✅ Cheap cross-session memory — a local decision log survives a lost session or `/clear` without re-sending or re-deriving context (spec 082)

---

## Use Cases

### 🔍 Code Review
```
"Review this PR — what's the impact?"
→ Claude analyzes all affected files using the graph
→ Shows complete dependency tree
```

### 🏗️ Architecture Questions
```
"Walk me through the auth flow from login page to API"
→ Claude traces through the graph
→ Builds accurate architecture diagram
```

### 🚀 Refactoring Safely
```
"Can I move this service to a separate module?"
→ Claude checks all dependents in the graph
→ Shows exact breaking points
→ Suggests refactoring plan
```

### 📚 Onboarding New Team Members
```
"Explain this project structure to me"
→ Claude understands actual architecture
→ No guessing, no hallucinations
→ Accurate explanation with real code references
```

---

## Performance

| Project Size | Scan Time | Graph Size |
|---|---|---|
| 50 files | ~5 sec | ~150 KB |
| 500 files | ~30 sec | ~2 MB |
| 1000+ files | ~1 min | ~5 MB |

---

## Token Efficiency

Nodum uses **semantic search and hierarchical clustering** to avoid dumping the entire graph into
context on every query:

### 📊 Multi-Turn Caching (Phase 1)
- Detects related queries within a conversation
- Reuses context from previous searches (faster — a cache hit skips re-scoring, though it returns
  the same context a fresh search would have found, so it isn't a separate token saving)

### 🧠 Semantic Search (Phase 2)
- Uses embeddings for meaning-aware node discovery
- Combines semantic + keyword scoring (60/40 blend)
- Graceful fallback to keywords if embeddings unavailable

### 🔗 Hierarchical Clustering (Phase 3)
- Groups related nodes by file/type/proximity
- Shows cluster summaries instead of listing all nodes
- Cluster expansion on demand via `expand_cluster` tool

**Where the real numbers live:** every `search_graph` response reports its own measured savings
against a full-graph-dump baseline — computed per call, not a fixed marketing percentage (v2.2.0
replaced the hardcoded figures this section used to quote with that real, per-response number).
Every MCP tool call is also logged to `~/.nodum/<project>/logs/metrics.jsonl`, so real-session
efficiency is inspectable directly rather than taken on faith.

---

## How It Works

### 1. Code Scanning
Uses language-specific parsers to extract:
- Files and their groups (ui, service, model, etc.)
- Functions, classes, interfaces
- Imports and dependencies

### 2. Graph Generation
Builds a directed graph:
- **Nodes**: files, functions, classes
- **Edges**: imports, calls, extends, implements

### 3. Storage
Saves to `~/.nodum/projectname/`:
- `graph.json` — the knowledge graph
- `SUMMARY.md` — auto-generated project summary
- `activity.md` — sync history

### 4. Claude Access via MCP
- Nodum MCP server exposes 16 tools
- Claude Code calls these tools on demand
- Graph stays local, nothing uploaded

---

## Supported Languages

| Language | File Types | Parser | What's Extracted |
|---|---|---|---|
| TypeScript | .ts, .tsx | TypeScript compiler API | imports, functions, classes, interfaces, methods, same-file `calls` |
| Python | .py | tree-sitter | imports, functions, classes, methods, same-file `calls` |
| Java | .java | tree-sitter | imports, methods, constructors, classes, interfaces, same-file `calls` |
| JavaScript | .js, .jsx | tree-sitter | imports, functions, classes, methods, same-file `calls` |
| Swift | .swift | tree-sitter | imports, classes, structs, enums, actors, extensions, protocols, methods, same-file `calls` |
| Objective-C | .m, .h | tree-sitter | imports, classes, categories/extensions, protocols, methods, C functions, same-file `calls` (incl. `self`/`super` message sends) |
| Go | .go | tree-sitter | imports, structs, interfaces, functions, methods (incl. cross-file receiver attribution), same-file `calls` |
| Kotlin | .kt | tree-sitter | imports, functions, classes, interfaces, enums, methods, same-file `calls` |
| Dart | .dart | tree-sitter | imports (`package:` via `pubspec.yaml`, relative, exports, parts), classes, mixins, enums, extensions, functions, methods, same-file `calls` |

Python, Java, and JavaScript migrated from line-regex to tree-sitter in v2.6.0; Swift and
Objective-C support shipped in v2.7.0, including cross-language import resolution — a Swift
`import Foo` resolves to `Foo`'s Objective-C files and vice versa, so a mixed project renders as
one connected graph. Go shipped in v2.9.0. Kotlin also migrated off line-regex in v2.9.0, gaining
real `method` nodes and `calls` edges it never had before. See [ROADMAP.md](./docs/development/ROADMAP.md)
for details.

---

## Benchmarks

`benchmarks/ab/` compares Claude Code with and without nodum on the same tasks. See
[spec 083](./docs/development/completed/083-value-ab-benchmark/spec.md) for the method, results and
limits.

An older suite measures a small fixture project, only when started by hand
(`.github/workflows/benchmark-accuracy.yml`). It needs an API key that has not been set up, so it
has produced no results, and it does not gate merges. Its original v2.0 figures (~83%/68%/20%/90%) were the initial design targets rather
than numbers with confidence intervals behind them; the trustworthy, up-to-date signal is the
real per-response percentage every `search_graph` call now reports (see Token Efficiency above)
and the per-session log at `~/.nodum/<project>/logs/metrics.jsonl`.

See [benchmarks/README.md](./benchmarks/README.md) for the suite's methodology.

---

## Project Structure

```
nodum/
├── packages/
│   ├── core/               # Code parsing + graph generation
│   ├── query/              # Transport-neutral search/context logic (used by mcp)
│   ├── cli/                # Command-line interface
│   ├── server/             # HTTP server (3D viewer)
│   ├── mcp/                # MCP server (Claude integration)
│   ├── lsp/                # Language Server Protocol binary (nodum-lsp)
│   └── vscode-extension/   # VS Code/Cursor/Windsurf extension
├── benchmarks/         # Token efficiency benchmarks & demos
├── docs/
│   ├── guides/         # Getting started & usage
│   │   ├── QUICKSTART.md
│   │   ├── SETUP-GUIDE.md
│   │   └── RUN.md
│   ├── architecture/   # Technical deep dives
│   │   ├── MCP.md
│   │   └── SMART-CONTEXT.md
│   └── development/    # Contributing & planning
│       ├── PUBLISH.md
│       └── ROADMAP.md
├── README.md           # Main readme (you are here)
├── CHANGELOG.md        # Release notes
└── CLAUDE.md           # Project context for Claude
```

---

## Installation Options

### Global Install (Recommended)
```bash
npm install -g @caiquebrito/nodum-cli @caiquebrito/nodum-mcp
nodum sync
```

### Local Install
```bash
npm install @caiquebrito/nodum-cli @caiquebrito/nodum-mcp
npx nodum sync
```

### From Source
```bash
git clone https://github.com/caiquebrito/nodum
cd nodum
npm install
npm run build
npm install -g .
```

---

## Roadmap

88 specs shipped so far, each with real end-to-end verification against synced projects — see
[`docs/development/completed/`](./docs/development/completed/). Current published version is
**v2.19.1** across the five lockstep packages (`core`, `cli`, `mcp`, `query`, `server`).

### ✅ TypeScript import links, Dart/Flutter, `metrics --share` (shipped as v2.19.0, specs `080`, `083`–`085`)
- **085 — TypeScript import links**: projects importing `foo.ts` as `./foo.js` had no import links, so
  `trace_impact`, cycles, dead code and bottlenecks were wrong for them. **Run a full `nodum sync` once
  per project after upgrading.** Tools also accept a file path or name instead of only a node ID.
- **080 — Dart/Flutter support**: `package:` imports resolve through each package's `pubspec.yaml`.
- **084 — `nodum metrics --share`**: a usage summary you can read and choose to post; nothing is sent.
- **083 — with/without comparison**: a benchmark of Claude Code with and without nodum.

### ✅ `packages/server` real authentication, local decision log (shipped as v2.18.0, specs `078`, `082`)
- **078 — `packages/server` auth, built on the third look**: considered and declined twice before
  as not yet urgent; `nodum serve` now requires a token on `/api/*` when bound beyond loopback
  (`?token=` or an `Authorization` header, constant-time compared). Loopback (the default) stays
  exactly as before — no token generated, no credential required
- **082 — local decision log for cheap cross-session memory**: `nodum note "<message>"` /
  `nodum notes [--limit N]` (CLI) and `add_note`/`get_notes` (MCP tools) all share one
  `<project>/memory/DECISIONS.md`, capped at the most recent 50 entries. Only the single latest
  entry auto-surfaces into the project's `CLAUDE.md` — full history is always an opt-in pull, so
  recovering a lost session never grows per-prompt token cost

### ✅ Kotlin `expect`/`actual` arc fully closed, `nodum-query` install fix (shipped as v2.17.3, specs `076`, `077`, `079`, `081`)
- **076 — Kotlin top-level properties**: `expect val`/`actual val` pairs now get a real
  `'property'` node and link correctly — the second of three gaps spec 055 documented.
  `applyExpectActual` needed zero changes (it already matched generically); a real `packages/lsp`
  exhaustiveness bug was caught by `npm run build` before any test ran
- **077 — Kotlin package-path matching, re-verified, no code**: re-synced the only real KMP
  project on this machine at full-repo scale (21,447 files — a strict superset of spec 055's
  original hand-picked fixture) and found zero real `expect`/`actual` collisions across
  packages — closes the last of the three gaps as verified-sufficient rather than shipping
  matching logic nobody needs
- **079 — Cross-language near-duplicate detection, researched, no code**: built and calibrated a
  candidate language-agnostic similarity signal across 6 languages; real same-function vs.
  different-function score distributions overlapped enough that no threshold was defensible —
  closed honestly as "not viable yet," the outcome this spec's own scope allowed for
- **081**: fixed a real `npm install -g @caiquebrito/nodum-mcp` 404 caused by `nodum-query` being
  marked `private` and left out of the publish group since spec 071 split it out

### ✅ LSP arc + Kotlin expect/actual member linking (shipped as v2.17.2)
- `nodum-lsp` (spec 072): a real Language Server Protocol binary over the graph — `workspace/symbol`,
  hover, document symbols, code lenses, references, and inline diagnostics for cycles/dead
  code/architecture violations, reaching any LSP-speaking IDE with zero per-IDE code
- `nodum-vscode` (spec 073): a VS Code extension (also covers Cursor/Windsurf) wrapping
  `vscode-languageclient` around `nodum-lsp`, plus Neovim/Helix/Zed setup docs — see
  [`docs/guides/LSP-SETUP.md`](./docs/guides/LSP-SETUP.md). JetBrains/Android Studio and Visual
  Studio deferred this pass, both needing real in-IDE verification
- Xcode (spec 074): closed via a documented, reasoned deferral — no general LSP or MCP client
  exists in Xcode; Swift/ObjC developers keep the existing CLI/MCP/VS Code path
- Kotlin `expect`/`actual` class-body members (spec 075): methods inside an `expect`/`actual class`
  now get tagged and correctly linked, not just top-level declarations — closes the first of three
  real gaps spec 055 documented as follow-ups
- Real check: every capability verified against a real spawned `nodum-lsp` process and a real
  synced project; the packaged `.vsix` was unzipped and inspected directly; the Kotlin fix was
  verified against a real `nodum sync` run, numbers in
  [`docs/development/ROADMAP.md`](./docs/development/ROADMAP.md)

### ✅ Measurement & retrieval accuracy, plus a dead-code follow-on (shipped as v2.17.1)
- Second gate release, same spirit as v2.5.0: built an offline retrieval-quality harness and a
  real `tokensPerCorrectAnswer` computation first, then used them to validate three real retrieval
  fixes with before/after numbers instead of estimates
- Fixed a real hybrid-search bug (`mergeScores` combined an 0-40 keyword rank with a 0-1 cosine
  similarity via weighted sum, making semantic search functionally near-disabled) with Reciprocal
  Rank Fusion — golden-set MRR `0.821 → 0.962`
- Enriched node embedding text with graph context (file/module/layer/calls/callers, not just
  `"<label> <type>"`) — fixed its target zero-lexical-overlap case, with a small, root-caused
  regression elsewhere disclosed rather than hidden behind an aggregate number
- Added identifier-aware, IDF-weighted keyword scoring, cached the raw-dump token baseline
  (9.08x faster per `search_graph` call), and cut context-rendering cost (63-78x faster adjacency
  reuse)
- Also: dead-code detection no longer flags CI/shell-invoked scripts as unreachable, and
  `packages/mcp`'s query logic moved into a new transport-neutral `packages/query` workspace — the
  first step toward LSP-based IDE reach — see [`docs/development/ROADMAP.md`](./docs/development/ROADMAP.md)'s "Universal IDE reach via LSP" section
- Real check: every retrieval-quality fix validated against `benchmarks/retrieval/retrieval-eval.ts --embeddings` before and after, numbers in [`docs/development/ROADMAP.md`](./docs/development/ROADMAP.md)

### ✅ Fix dead-code/duplication/cycle/bottleneck accuracy (shipped as v2.17.0)
- A user-supplied, independently-verified real-world audit against a Kotlin/Android app found
  dead-code detection at ~13% precision and duplication at ~20-40% — plain complexity/fan-in
  counting was 100% accurate, so the gaps were graph-resolution issues, not the underlying numbers
- Fixed: Kotlin same-package/no-import symbol resolution, AndroidManifest.xml entry-point
  awareness, a self-import false-positive cycle, duplication findings naming the wrong symbol, and
  a bottleneck score that conflated fan-in with actual complexity/risk
- Real check: verified against the actually-published `@caiquebrito/nodum-core@2.17.0` package via
  a fresh `npm install`, not just the local build

### ✅ Work around the Node/V8 WASM compiler crash on large syncs (shipped as v2.16.0)
- Closes a five-spec investigation (055 → 056 → 058 → 059 → 060) into a real Node `v25.9.0` crash on
  very large syncs. Root-caused via a real native stack trace to a genuine bug in V8's Turboshaft
  WASM optimizing compiler — not this codebase — and confirmed by elimination against measured V8
  flags that `--liftoff-only` (baseline-only WASM compilation) avoids it entirely
- `nodum` and `nodum-mcp` now transparently re-exec themselves with `--liftoff-only` — neither
  `NODE_OPTIONS` nor a runtime flag flip can apply it, both verified directly
- Real check: the exact real ~21,447-file Kotlin Multiplatform project that crashed since v2.12.0
  now completes end to end on Node `v25.9.0` with zero manual configuration — 246,186 dependencies

### ✅ Fix `applyExpectActual`'s array-spread stack overflow (shipped as v2.15.0)
- Closed out the investigation started in v2.13.0 and continued in v2.14.0: the real
  `Maximum call stack size exceeded` bug was `applyExpectActual` spreading a large array into a
  function call, not any tree-sitter parser's recursive walk as originally suspected
- Real check: the exact real ~21,447-file Kotlin Multiplatform project that never once fully synced
  across three prior specs completed end to end for the first time — 246,186 real dependencies, 18
  correct `expect`/`actual` pairs
- The original Node `v25.9.0`-specific V8 WASM crash this investigation started from remains a
  separate, open item — see ROADMAP.md's "Known issue" section

### ✅ Preserve the real stack trace on sync failures (shipped as v2.14.0)
- `nodum sync` failures now print the real underlying stack trace, not just a message — directly
  unblocks investigating the known large-project sync crash below without another expensive
  multi-hour real-project sync just to see where it happens

### ✅ Tree-sitter parser leak fix, MCP registerTool migration (shipped as v2.13.0)
- Fixed a real resource leak: every tree-sitter parser leaked a `TSParser` instance per file.
  Real re-verification found this alone does **not** fully resolve a known large-project sync
  crash — confirmed Node-version-specific, with a second, separate stack-overflow bug also found
  in the process. Documented honestly rather than overstated — see ROADMAP.md for the full account
- Migrated the MCP server from the deprecated `Server` API to `McpServer`/`registerTool` — all 14
  tool schemas rewritten as zod (mechanical, no behavior change); found and fixed a real
  TypeScript compiler limitation along the way

### ✅ Viewer Sync fix, MCP SDK version bump, KMP expect/actual edges (shipped as v2.12.0)
- Removed the viewer's Sync button, which called a `POST /api/sync` endpoint that has never
  existed — `packages/server` stays read-only by design
- Bumped the MCP SDK from `^0.7.0` to `^1.30.0` (scoped: kept the still-supported low-level
  `Server` API, added `zod` as an explicit dependency, added `index.ts`'s first-ever tests)
- New Kotlin `expect`/`actual` edge detection (`Node.platformModifier`, a new `actualizes`
  relation) — the real remaining KMP prerequisite, verified against a genuine local
  multiplatform project

### ✅ MCP protocol fix, Kotlin module labeling, near-duplicate grouping (shipped as v2.11.0)
- Fixed a real MCP protocol bug: every tool-call error response was schema-invalid per the SDK's
  own `CallToolResultSchema` — likely surfacing to a real client as a transport failure instead of
  the actual error message
- New path-derived `Node.module` field (Gradle module labeling, e.g. `forro/feature`) — no
  `settings.gradle` parsing needed; verified against a real project's actual declared modules
- New all-pairs near-duplicate grouping (`nodum duplicates --fuzzy`) — real-scale verification
  against a large real project caught and fixed a genuine bug where the original grouping semantic
  merged thousands of unrelated functions into one meaningless group, before it shipped

### ✅ Housekeeping, server hardening, near-duplicate detection, Kotlin source-sets (shipped as v2.10.0)
- Fixed a real, confirmed path-traversal vulnerability in `nodum serve`'s HTTP API, plus an
  unauthenticated `0.0.0.0` bind — now loopback-only by default
- `find_similar_code`/`nodum similar-code` is now genuinely fuzzy (MinHash signatures), not just
  exact-match — the default threshold was calibrated against real code, not asserted
- Fixed a real stack-detection gap: Kotlin/Android projects using the Kotlin DSL
  (`build.gradle.kts`) went completely undetected — confirmed against real projects on this
  codebase's own dev machine
- Repo housekeeping (stale files, version reconciliation)

### ✅ Go, Kotlin tree-sitter migration, cognitive complexity (shipped as v2.9.0)
- First-class Go support via tree-sitter — structs, interfaces, functions, methods (including
  cross-file receiver attribution), real complexity, `duplicateHash`, same-file `calls` edges
- Kotlin finally migrated off line-regex extraction — real `method` nodes, same-file `calls`
  edges, a dedicated `enum` type, and a real extension-function-extraction bug fixed along the way
- A second, nesting-depth-aware complexity metric (cognitive complexity) alongside the existing
  cyclomatic one, across all 8 languages — `nodum complexity --cognitive`
- KMP and Dart/Flutter support were deliberately deferred, not shipped half-right — see
  [ROADMAP.md](./docs/development/ROADMAP.md) for why

### ✅ Adaptive context budgeting (shipped as v2.8.0)
- `search_graph` accepts an optional `token_budget` — context fills greedily by relevance until
  the budget is spent, instead of a fixed node-count truncation
- In-process graph cache — MCP handlers no longer re-parse `graph.json` from disk on every tool
  call; some real projects' graphs run tens of MB
- Bounded-concurrency file discovery (real wall-clock win, verified byte-identical output) plus a
  tree-sitter parser safety fix and new `.nodumrc.json` file-size/file-count sync guardrails

### ✅ iOS: Swift + Objective-C (shipped as v2.7.0)
- Full Swift and Objective-C parsers via tree-sitter — classes, structs, enums, protocols,
  extensions/categories, methods, real complexity, `duplicateHash`, same-file `calls` edges
- Unified cross-language import resolution — a Swift `import Foo` resolves to `Foo`'s
  Objective-C files and vice versa, so a mixed project renders as one connected graph instead of
  two disconnected islands
- Zero changes to core graph-generation code required — proves the tree-sitter parser plugin
  architecture (v2.6.0) generalizes to a language family sharing nothing with the parsers that
  existed before it

### ✅ Tree-sitter foundation + `calls` edges (shipped as v2.6.0)
- Python, Java, and JavaScript migrated from line-regex to real tree-sitter ASTs; TypeScript stays
  on the compiler API for its resolved-type data
- New same-file `calls` edges (bare-identifier calls, e.g. `foo()` — not `this.foo()`)
- Python gets real cross-file imports for the first time; JavaScript gets `line` numbers and real
  class-member extraction for the first time; Java gets constructor extraction

### ✅ Truth & measurement (shipped as v2.5.0)
- Real token accounting on every `search_graph` response — no more hardcoded percentage strings
- Fixed an unbounded-context bug where a hub file's dependents could blow context open
- Benchmark suite moved into CI and gated on every PR

### ✅ v2.1.0 — Speed & scale
- **Incremental sync** — file-hash-based change detection, `nodum sync --incremental`
- **`nodum watch`** — auto-sync on file changes
- **Enhanced CLI** — `init`, `config`, `export` (JSON/GraphML/CSV), `diff`
- **Real cross-file import edges** — TS/JS/Kotlin/Java import resolution
- **5 analyzers** — `cycles`, `dead-code`, `architecture`, `complexity`, `duplicates`
- **5 MCP tools** — `trace_impact`, `find_bottlenecks`, `explain_architecture`, `find_similar_code`, `suggest_refactoring`

### ✅ v2.0.0
- **Multi-Turn Caching** — reuses context across related queries in a conversation
- **Semantic Search** — meaning-aware node discovery with embeddings
- **Hierarchical Clustering** — cluster summaries instead of a full node dump
- **expand_cluster tool** — on-demand cluster expansion
- TypeScript/Node.js monorepo, 5 language parsers, MCP integration, 3D graph viewer, benchmark suite

### 🔮 v3.0.0 — reframed as MCP-native, not a multi-AI adapter hub

The original v3.0 vision was per-provider adapters (OpenAI, Gemini, Ollama). MCP already gives
that for free — any MCP client (Claude Code, Cursor, Zed, Continue) can use Nodum today with zero
per-provider code. v3.0 is now about graph quality (type flow, data-flow edges) and a hardened,
verified-multi-client MCP server, not adapter breadth.

See [ROADMAP.md](./docs/development/ROADMAP.md) for the full plan and the reasoning behind it.

---

## Documentation

**Getting Started:**
- **[Quick Start](./docs/guides/QUICKSTART.md)** — 5-minute setup
- **[Setup Guide](./docs/guides/SETUP-GUIDE.md)** — Complete integration walkthrough
- **[Running Nodum](./docs/guides/RUN.md)** — CLI commands and usage
- **[Is nodum worth it on your repo?](./docs/guides/COMPARE.md)** — Compare Claude Code with and without nodum

**Architecture:**
- **[MCP Integration](./docs/architecture/MCP.md)** — MCP architecture and API
- **[Smart Context](./docs/architecture/SMART-CONTEXT.md)** — v2.0 optimizations

**Development:**
- **[Contributing](./CONTRIBUTING.md)** — Spec-driven workflow: branching, writing a spec, opening a PR
- **[Publishing](./docs/development/PUBLISH.md)** — Release mechanics: changesets, cutting a version
- **[Roadmap](./docs/development/ROADMAP.md)** — Shipped releases and what's next

**Benchmarks:**
- **[Benchmarks](./benchmarks/README.md)** — Token efficiency metrics and v2.0 results

---

## FAQ

**Q: Is my code uploaded anywhere?**
A: No. Everything stays local in `~/.nodum/`. Nothing touches the cloud.

**Q: Do I need the MCP server to use the CLI/viewer?**
A: No. `nodum sync` and `nodum serve` work standalone. MCP is optional for Claude integration.

**Q: How much disk space does it use?**
A: ~5 MB per 1000 files. Completely depends on project size.

**Q: Can I delete ~/.nodum/?**
A: Yes. It's safe to delete anytime. Just rescan with `nodum sync` to rebuild.

**Q: What languages does it support?**
A: TypeScript, Python, Java, JavaScript, Swift, Objective-C, Go, Kotlin, and Dart — all real AST-based
parsing (TypeScript via the compiler API, the rest via tree-sitter).

**Q: Is this production-ready?**
A: Yes — v2.19.1 is stable and in active use. Roadmap is public, contributions welcome.

**Q: Can I self-host the MCP server?**
A: Not yet — local only for now. Self-hosting isn't on the near-term roadmap; the MCP server is designed to run alongside your own Claude Code session, not as a shared service.

---

## Contributing

Found a bug? Have a feature idea? Open an issue or PR!

- **Issues**: https://github.com/caiquebrito/nodum/issues
- **Discussions**: https://github.com/caiquebrito/nodum/discussions

---

## License

MIT — use freely, modify, distribute. See [LICENSE](./LICENSE).

---

## Links

- 📦 **npm** (main): https://www.npmjs.com/package/@caiquebrito/nodum-cli
- 🤖 **npm** (MCP): https://www.npmjs.com/package/@caiquebrito/nodum-mcp
- 🐙 **GitHub**: https://github.com/caiquebrito/nodum
- 💬 **Discussions**: https://github.com/caiquebrito/nodum/discussions

---

## Made With

- **TypeScript** — type safety
- **Node.js** — runtime
- **3d-force-graph** — 3D visualization
- **Model Context Protocol** — Claude integration
- **Commander.js** — CLI
- **Express.js** — HTTP server

---

## Credits

Built by **Caique Brito** in Brazil 🇧🇷

Inspired by the need for Claude to understand entire codebases without constant re-explanation.

---

**[Get Started Now →](./docs/guides/SETUP-GUIDE.md)**

**Version 2.19.1** · MIT License · No cloud, no subscriptions, no BS.
