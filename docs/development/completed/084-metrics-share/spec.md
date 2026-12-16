# 084 — `nodum metrics --share`: a usage summary people can choose to post

## Status: done

Built as designed. `nodum metrics --share` lives in `packages/cli/src/commands/metrics-share.ts`;
the list of known tool names is `MCP_TOOL_NAMES` in `packages/core`.

**Real end-to-end check:** synced a project named `acme-secret-app` with the built CLI, made real
calls through the built MCP server over stdio (including a search for `payrollmerger login`), then
ran `nodum metrics --share`. stdout was valid JSON, and searching it for the query, project name,
home path, username and hostname found nothing. `nodum metrics` on the same project now shows a 0%
cache-hit rate for two uncached searches; before, it showed no rate at all.

Settled while building:

- **What counts as a project**: only synced ones with a logged call. A call naming a project that
  doesn't exist still creates a log directory; its calls count, but it isn't a project.
- **Log entries with non-numeric durations or token counts are dropped**, so no text can pass
  through a number field.

Not yet checked: that the issue link opens the form. GitHub only serves forms from the default
branch, so this can only be checked after merge.

## Goal

Let someone who uses nodum send us useful usage numbers without nodum ever sending anything.
`nodum metrics --share` prints a short summary containing only a fixed list of fields; the user
reads it and, if they want, pastes it into a GitHub issue.

## Why now

We have no data on how anyone uses nodum. Every MCP call is already logged to
`~/.nodum/<project>/logs/metrics.jsonl`, but that file can't be shared as it is: it holds project
names and the full text of search queries, and its path names the project too.

The README promises "Everything local, nothing uploaded". Automatic collection would break that
promise or need consent prompts, a server, a privacy policy and a deletion process. With a small
user base, that cost isn't justified. Copy and paste needs none of it.

**What this data can't answer:** whether nodum helps. It shows which tools get called, how fast
they are and how often they fail, from people who chose to share. There is no "same task without
nodum" to compare with; that is the with/without comparison's job (spec 083).

## Scope

1. **Fix two wrong rates first.** `nodum metrics` can only ever report a cache-hit or truncation
   rate of 100%, or none at all. `withMetrics` (`packages/mcp/src/index.ts`) writes `cacheHit` and
   `truncated` only when they are true, while `summarizeMetrics`
   (`packages/cli/src/commands/metrics.ts`) divides by the calls where the field is present.
   Divide by successful `search_graph` calls instead, treating an absent field as false. This is
   done in the reader, so logs already on disk are reported correctly too. Existing tests that pin
   the old denominator change with it.
2. **`buildShareReport()`**, a pure function that builds the report field by field (see Design).
3. **`nodum metrics --share`**, which prints a notice, the report, and where to post it.
4. **An issue form**, `.github/ISSUE_TEMPLATE/usage-report.yml`, with one required box for the
   report and two optional questions: "What do you use nodum for?" and "Did it help? How could you
   tell?".
5. **README**: a short section under Data Storage saying what is shared, what never is, and that
   nothing is sent by nodum.

## Out of scope

- Any network request, including opening a browser or a prefilled issue URL. A prefilled URL would
  send the report to GitHub on page load, before the user has pressed submit.
- Opt-in automatic telemetry. Reconsider only if enough people share by hand to show demand, and
  after legal advice (LGPD/GDPR).
- Logging new fields. This spec only reads what is already there.
- Collecting or aggregating the posted reports.

## Design

### What is shared

| Field | Form | Why it's useful |
|---|---|---|
| `reportVersion` | `1` | Lets the format change later |
| `nodumVersion` | from the CLI's own version | Ties problems to a release |
| `node`, `platform` | major version; `darwin`/`linux`/`win32`/`other` | Crashes have been Node-specific (spec 060) |
| `activeDays` | number of distinct days with a call | Tried once, or used regularly? |
| `projects` | count, as a range | One project or many? |
| `projectFiles` | files in the largest project, as a range | Does speed hold up at size? |
| per tool: `calls`, `successRate`, `p50Ms`, `p95Ms`, `meanTokens` | numbers | Which tools earn their place |
| `search_graph` only: `cacheHitRate`, `truncationRate` | numbers | Checks the caching and budget defaults |

Ranges: projects `1`, `2-5`, `6+`; files `<100`, `100-999`, `1000-9999`, `10000+`. Rates are
rounded to whole percentages, durations and tokens to two significant figures.

### What is never shared

Query text, project names, file paths, code, dates or timestamps, usernames, hostnames, or any
machine or install identifier.

### Enforced by construction

The report is built by copying listed fields into a new object. It never starts from a log entry
and removes things, so a field added to `ToolCallMetric` later stays out unless someone adds it
here on purpose.

Tool names are the one string taken from the log. Only known names pass through; anything else is
counted under `other`. The list of known names lives in `packages/core`, and the existing MCP test
that counts registered tools also checks that the two lists match.

### All projects, not one

`--share` sums every project under the data directory, including `_unscoped`. That is more useful
than one project's numbers and says less about any single one. Passing a project path together with
`--share` is an error rather than being silently ignored.

### Output

The notice goes to stderr and the report to stdout, so `nodum metrics --share | pbcopy` copies
only the report. `--share --json` is an error: the report is already JSON.

```
Nothing has been sent. This is everything the report contains; read it before posting.
Posting it creates a public GitHub issue under your GitHub account:
https://github.com/caiquebrito/nodum/issues/new?template=usage-report.yml
```

The notice deliberately doesn't call the report anonymous. Its contents don't identify anyone, but
a GitHub issue is public and shows who posted it.

With no log entries at all, the command says so and prints no report. Unreadable lines are skipped,
as `parseMetricsJsonl` already does.

## Acceptance criteria

- [x] With one cached call out of four successful `search_graph` calls, `nodum metrics` reports a
      25% cache-hit rate (today: 100%). The same holds for truncation.
- [x] `--share` output has exactly the fields listed above, and nothing else.
- [x] A log seeded with a marker string in every free-text field (`query`, `projectName`, `tool`,
      an unknown extra field, and the project directory's own name) gives output without the marker.
- [x] Unknown tool names are counted under `other`.
- [x] No network request is made by `--share`.
- [x] stdout alone is valid JSON; the notice appears on stderr.
- [x] A missing data directory, an empty log and a torn last line are all handled without a crash.
- [x] The README promise "Everything local, nothing uploaded" is still true and unchanged.

## Test plan

- `packages/cli/src/commands/metrics.test.ts`: corrected rates, the exact key set of the report,
  the marker-string test, range boundaries, rounding, and several projects summed together.
- `packages/mcp/src/index.test.ts`: the known-tool list matches the registered tools.
- Real check: sync a project, make real MCP calls including one with a recognisable query, run the
  built CLI with `--share`, and search stdout for the query, project name, home path and username.
- Open the issue form on GitHub after merge and confirm the link in the notice lands on it.

## Success Metrics

No ranking or token-cost change, so no retrieval before/after applies. Success is learning
something: if nobody has posted a report three months after release, that is the answer to whether
automatic telemetry is worth building, and it shouldn't be.

## Related

- `docs/development/completed/065-*` — the metrics log and the `nodum metrics` command.
- Spec 083 — the with/without comparison, which measures whether nodum helps.
- `docs/development/completed/082-local-decision-log/spec.md` — same local-only posture.
