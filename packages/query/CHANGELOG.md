# @caiquebrito/nodum-query

## 2.19.2

### Patch Changes

- c1fac15: Internal cleanup of a code comment and test, with no change in behavior. First release from the recreated GitHub repository.
- Updated dependencies [c1fac15]
  - @caiquebrito/nodum-core@2.19.2

## 2.19.1

### Patch Changes

- a21aa25: Packages now link to their source repository on npm, and releases are set up for npm trusted publishing, which adds a verifiable record of the workflow that built each version.
- Updated dependencies [a21aa25]
  - @caiquebrito/nodum-core@2.19.1

## 2.19.0

### Minor Changes

- 742469d: Dart/Flutter support (spec 080): `.dart` files are now parsed for classes, mixins, enums, extensions, functions, methods, complexity, duplicate signals and same-file `calls`. `package:` imports resolve through each package's own `pubspec.yaml`, including across packages in a monorepo; `dart:` and pub dependencies are left unresolved. Custom parsers can implement the new optional `Parser.loadImportContext()` to pass project-level configuration to `resolveImport()`.
- 26c3922: Fix missing import links in TypeScript projects (spec 085). Imports written as `./foo.js` for a `foo.ts` source, re-exports (`export ... from`) and dynamic `import()` are now detected; before, projects using the `.js` style had no import links at all, so `trace_impact`, cycles, dead code and bottlenecks were wrong for them. **Run a full `nodum sync` once after upgrading.** Tools and commands that took only a node ID now also accept a file path or a name, and `find_similar_code` reports an unknown node as an error instead of "no similar code found".

### Patch Changes

- Updated dependencies [742469d]
- Updated dependencies [7381ea4]
- Updated dependencies [26c3922]
  - @caiquebrito/nodum-core@2.19.0

## 2.18.0

### Minor Changes

- d2ea1b1: New local, fully offline decision log for cheap cross-session memory (spec 082): `nodum note "<message>"` appends a timestamped entry to `<project>/memory/DECISIONS.md` (capped at the most recent 50) and surfaces only the single latest entry into the project's `CLAUDE.md`, independent of `nodum sync`'s existing sync-stats block. `nodum notes [--limit N]` reads back recent entries. Two new MCP tools, `add_note`/`get_notes`, give an agent the same round trip mid-session without shelling out to the CLI.

### Patch Changes

- Updated dependencies [d2ea1b1]
  - @caiquebrito/nodum-core@2.18.0

## 2.17.3

### Patch Changes

- 5573921: Publish `@caiquebrito/nodum-query` to npm. It was marked private in spec 071 (071-transport-neutral-query-layer), which kept it working inside this workspace via npm workspace symlinks but left it unpublished — since `@caiquebrito/nodum-mcp` depends on it as a normal registry dependency, every external `npm install -g @caiquebrito/nodum-mcp` has 404'd trying to resolve it since that spec shipped.
- Updated dependencies [d85dce9]
  - @caiquebrito/nodum-core@2.17.3
