# Is nodum worth it on your repo?

This compares Claude Code with and without nodum on a repo you choose: same questions, same model,
scored against answers you checked yourself. Repeat it on as many repos as you like.

**It spends real Claude Code usage**: every task runs 4 times by default (2 with nodum, 2 without).

## 1. Set up the computer (once)

You need Node 22 or later, git, and Claude Code, logged in.

```bash
git clone https://github.com/caiquebrito/nodum.git ~/nodum
cd ~/nodum
npm ci        # also builds nodum
```

To update it later: `cd ~/nodum && git pull && npm ci`.

## 2. Write the tasks (once per repo)

Keep the tasks file **outside the nodum folder**. Nodum's repo is public, and tasks describe your code.

```bash
mkdir -p ~/nodum-comparisons
```

Open Claude Code in the repo you want to test and paste this, with the file name changed:

> Write 5 tasks for comparing coding assistants on this repo, and save them to
> `~/nodum-comparisons/my-app.tasks.json` as a JSON array of
> `{"id": "...", "prompt": "...", "expectedFiles": ["..."]}`.
>
> Each task is a realistic question whose full answer is a list of files: what could break if a
> heavily used file changes (directly and indirectly), who uses a given function, where a behavior
> is implemented when the question doesn't use the code's own words, and which files a small feature
> would need to touch. Prefer questions that need several files to answer.
>
> Rules: `expectedFiles` are paths from the repo root and must be complete, with nothing extra. Say in
> the prompt exactly what counts, for example whether tests are included. Don't mention nodum in the
> prompts. **Don't use any nodum tool or nodum output to find the answers**: use text search and read
> the files. Then show me, for each task, how you confirmed every file.

Check the answers yourself before going on. A wrong answer key makes the result meaningless.

## 3. Check the setup (free)

```bash
cd ~/nodum
npm run compare -- --repo ~/code/my-app --tasks ~/nodum-comparisons/my-app.tasks.json --check
```

This validates the tasks and syncs a copy of the repo, without starting Claude. Look at the sync
output: if it finds far fewer files or dependencies than you expect, nodum doesn't read that project
well yet, and the comparison will mostly measure that.

## 4. Run it

Same command without `--check`:

```bash
npm run compare -- --repo ~/code/my-app --tasks ~/nodum-comparisons/my-app.tasks.json
```

To try a single task first, add `--only <task id> --runs 1` (2 Claude runs).

It only uses **committed** files and works on copies, so your repo and your own `~/.nodum` are not
changed. If a login or usage limit stops it, the finished runs are kept, but a new run starts over.

## 5. Read the result

```bash
npm run compare:report
```

This builds one page, `~/nodum-comparisons/report.html`, with charts for every project you compared and
a plain answer for each: better, worse, no clear difference, or not enough data yet. Build it again
after each comparison to see the change over time. It's free: it only reads saved results. A verdict
needs 5 tasks and 10 runs per side, and uses only results from your latest nodum version and model.

Each comparison gets its own dated folder in `~/nodum-comparisons/<repo>/`, with `summary.md`,
`results.jsonl` and the full transcripts. These contain your code, so don't post them publicly.

- **Score**: 1.00 means every answer was exactly right. A higher score with nodum matters most.
- **Input tokens, cost, seconds**: lower with nodum is better, but only if the score didn't drop.
- **"Runs with nodum available that used it"**: if this is low, differences are mostly chance.

Claude varies from run to run, so treat small differences as a tie. The page
says "better" only if the score is at least as good and the cost at least 15% lower on most tasks, or
the score is at least 0.05 higher at a similar cost, and only if Claude used nodum in at least half the
runs. Look for that on two different repos before deciding.

## Limits

- Tasks are questions about files; it doesn't grade code changes in other repos.
- Imports through `tsconfig` aliases (`@/foo`) and between packages of a monorepo aren't linked yet.
- For a repo you don't own, check that its code may be sent to Claude through your account.
