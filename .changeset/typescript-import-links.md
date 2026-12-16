---
"@caiquebrito/nodum-core": minor
"@caiquebrito/nodum-cli": minor
"@caiquebrito/nodum-query": minor
"@caiquebrito/nodum-mcp": minor
---

Fix missing import links in TypeScript projects (spec 085). Imports written as `./foo.js` for a `foo.ts` source, re-exports (`export ... from`) and dynamic `import()` are now detected; before, projects using the `.js` style had no import links at all, so `trace_impact`, cycles, dead code and bottlenecks were wrong for them. **Run a full `nodum sync` once after upgrading.** Tools and commands that took only a node ID now also accept a file path or a name, and `find_similar_code` reports an unknown node as an error instead of "no similar code found".
