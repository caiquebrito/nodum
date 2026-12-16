# 086 — Run the with/without comparison on any repo

## Status: done

`npm run compare -- --repo <path> --tasks <file>` runs the spec 083 comparison on another repo, with
tasks from a JSON file. `docs/guides/COMPARE.md` covers it from a fresh computer to reading results.

## Goal

Let the comparison be repeated on the repos people work in daily. The 083 pilot could only run on
nodum itself, with tasks written in its source.

## Scope

- `--repo` and `--tasks`: an array of `{ id, prompt, expectedFiles }`, kept outside this public repo.
- Tasks are validated before any usage is spent, including that each expected file is committed.
- `--check`: validates the tasks and syncs the repo without starting Claude.
- `--work` is now optional; results default to `~/nodum-comparisons/<repo>/<date>/`.
- The summary table is also saved as `summary.md`.

## Out of scope

- Planted-bug tasks in other repos: each needs its own way to install and run tests.
- Resuming a comparison that stopped halfway.
- Computing answer keys automatically. It would only cover some languages and question types.

## Acceptance criteria

- [x] Runs on a repo without a `CLAUDE.md`, and leaves that repo and `~/.nodum` unchanged.
- [x] The built-in tasks still run when `--repo` is not given.
- [x] A wrong path in a task fails before Claude starts.

## Test plan

`benchmarks/ab/ab.test.ts` covers task parsing. The runner was exercised end to end with a stand-in
for the `claude` command, so no real comparison has been run through `--repo` yet.

## Related

- Spec 083 — the comparison and its pilot.
