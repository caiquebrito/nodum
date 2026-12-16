---
"@caiquebrito/nodum-core": minor
"@caiquebrito/nodum-cli": minor
---

`nodum metrics --share` (spec 084) prints a usage summary across all projects that is safe to post publicly: per-tool call counts, speed and success rates, with no query text, project names, paths or dates. Nodum sends nothing itself. Also fixes `nodum metrics`, whose cache-hit and truncation rates could only show 100% or nothing.
