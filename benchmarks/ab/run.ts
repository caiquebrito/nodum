/**
 * Paired comparison of Claude Code with and without nodum, on the same tasks.
 * Uses the local Claude Code login, so runs count against that plan's usage.
 *
 *   npm run compare -- [--repo <path> --tasks <tasks.json>] [--check] [--work <empty dir>] [--ref HEAD] [--runs 2] [--model sonnet] [--only <task id>]
 *
 * Without --repo it runs the built-in tasks on nodum itself. --check validates the tasks and syncs
 * the repo, but never starts Claude. See docs/guides/COMPARE.md.
 */
import { execFileSync, spawnSync } from 'child_process';
import { homedir } from 'os';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, symlinkSync, writeFileSync, rmSync } from 'fs';
import { basename, dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';
import { parseArgs } from 'util';
import { TASKS, parseTasks, type Task } from './tasks.js';
import { gradeFiles, parseAnswer, summarize, type Arm, type RunResult } from './grade.js';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const { values } = parseArgs({
  options: {
    repo: { type: 'string' },
    tasks: { type: 'string' },
    check: { type: 'boolean', default: false },
    work: { type: 'string' },
    ref: { type: 'string', default: 'HEAD' },
    runs: { type: 'string', default: '2' },
    model: { type: 'string', default: 'sonnet' },
    only: { type: 'string' },
  },
});
if (Boolean(values.repo) !== Boolean(values.tasks)) throw new Error('--repo and --tasks go together');
// The repo being worked on; nodum itself always runs from this checkout.
const target = values.repo ? realpathSync(values.repo) : REPO;
const name = basename(target);
const workDir = values.work ?? join(homedir(), 'nodum-comparisons', name, new Date().toISOString().replace(/[:.]/g, '-'));
mkdirSync(workDir, { recursive: true });
const work = realpathSync(workDir);
if (readdirSync(work).length) throw new Error(`${work} is not empty`);

const sh = (cmd: string, args: string[], cwd: string, env = process.env) =>
  execFileSync(cmd, args, { cwd, env, encoding: 'utf-8', maxBuffer: 1 << 28 });

// nodum gets its own HOME, so neither the sync nor the MCP server touches the user's ~/.nodum.
const nodumHome = join(work, 'nodum-home');
const nodumEnv = { ...process.env, HOME: nodumHome };
mkdirSync(nodumHome);

const mcpConfig: Record<Arm, string> = { with: join(work, 'mcp-with.json'), without: join(work, 'mcp-without.json') };
writeFileSync(mcpConfig.with, JSON.stringify({
  mcpServers: { nodum: { command: process.execPath, args: [join(REPO, 'packages/mcp/dist/index.js')], env: { HOME: nodumHome } } },
}));
writeFileSync(mcpConfig.without, JSON.stringify({ mcpServers: {} }));

/** A history-free copy of the snapshot, so neither the planted bug nor the answers can be read from git. */
function prepare(task: Task, arm: Arm): string {
  // Same basename in both arms: it's the project name nodum registers.
  const dir = join(work, arm, name);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const tar = execFileSync('git', ['archive', values.ref!], { cwd: target, maxBuffer: 1 << 28 });
  execFileSync('tar', ['-x', '-C', dir], { input: tar });

  // Both arms start without nodum's own CLAUDE.md block; the sync below adds it back for `with`.
  const claudeMd = join(dir, 'CLAUDE.md');
  if (existsSync(claudeMd)) writeFileSync(claudeMd, readFileSync(claudeMd, 'utf-8').replace(/<!-- nodum:start -->[\s\S]*<!-- nodum:end -->\s*/, ''));

  if (task.seed) {
    const file = join(dir, task.seed.file);
    const source = readFileSync(file, 'utf-8');
    if (source.split(task.seed.find).length !== 2) throw new Error(`${task.id}: seed text must occur exactly once`);
    writeFileSync(file, source.replace(task.seed.find, () => task.seed!.replace));
  }
  if (arm === 'with') {
    const log = sh(process.execPath, [join(REPO, 'packages/cli/dist/bin/nodum.js'), 'sync', dir], dir, nodumEnv);
    if (values.check) console.log(log);
  }

  sh('git', ['init', '-q'], dir);
  sh('git', ['add', '-A'], dir);
  sh('git', ['-c', 'user.name=ab', '-c', 'user.email=ab@example.invalid', 'commit', '-qm', 'snapshot'], dir);
  return dir;
}

const ALLOWED = ['Read', 'Grep', 'Glob', 'Edit', 'Write', 'ToolSearch', 'Bash(grep:*)', 'Bash(rg:*)', 'Bash(ls:*)', 'Bash(git grep:*)', 'mcp__nodum'];

function gradeFix(task: Task, dir: string): number {
  // Grade with the snapshot's own test file, whatever the run did to it.
  const testPath = join(task.test!.pkg, task.test!.file);
  writeFileSync(join(dir, testPath), sh('git', ['show', `${values.ref}:${testPath}`], REPO));
  if (!existsSync(join(dir, 'node_modules'))) symlinkSync(join(REPO, 'node_modules'), join(dir, 'node_modules'));
  const run = spawnSync(join(REPO, 'node_modules/.bin/vitest'), ['run', task.test!.file], { cwd: join(dir, task.test!.pkg), encoding: 'utf-8' });
  return run.status === 0 ? 1 : 0;
}

function runOnce(task: Task, arm: Arm, rep: number): RunResult {
  const dir = prepare(task, arm);
  if (task.kind === 'fix' && gradeFix(task, dir) !== 0) throw new Error(`${task.id}: the test passes with the bug planted`);
  rmSync(join(dir, 'node_modules'), { force: true });

  const started = Date.now();
  const child = spawnSync('claude', [
    '-p', task.prompt,
    '--model', values.model!,
    '--output-format', 'stream-json', '--verbose',
    '--strict-mcp-config', '--mcp-config', mcpConfig[arm],
    '--setting-sources', 'project',
    '--permission-mode', 'default',
    '--allowedTools', ALLOWED.join(','),
    '--disallowedTools', 'Agent,WebSearch,WebFetch',
    '--no-session-persistence',
    '--max-budget-usd', '1.5',
  ], { cwd: dir, encoding: 'utf-8', maxBuffer: 1 << 28, timeout: 10 * 60_000, stdio: ['ignore', 'pipe', 'pipe'] });
  const wallMs = Date.now() - started;
  writeFileSync(join(work, `${task.id}.${arm}.${rep}.jsonl`), child.stdout);

  const events = child.stdout.split('\n').filter(Boolean).map(l => JSON.parse(l));
  const result = events.find(e => e.type === 'result');
  if (!result || (result.is_error && result.subtype === 'success')) {
    // Login, rate-limit or API failure: says nothing about either arm, so stop rather than score it as a miss.
    throw new Error(`${task.id}/${arm}: ${result?.result ?? child.stderr ?? child.error}`);
  }
  const tools = events
    .filter(e => e.type === 'assistant')
    .flatMap(e => e.message.content)
    .filter(b => b.type === 'tool_use')
    .map(b => b.name as string);
  const usage = result.usage;

  return {
    task: task.id, arm, rep,
    score: task.kind === 'fix' ? gradeFix(task, dir) : gradeFiles(parseAnswer(result.result ?? ''), task.expected!(dir)),
    outcome: result.subtype,
    inputTokens: usage.input_tokens + usage.cache_creation_input_tokens + usage.cache_read_input_tokens,
    outputTokens: usage.output_tokens,
    costUsd: result.total_cost_usd,
    turns: result.num_turns,
    wallMs,
    toolCalls: tools.length,
    nodumCalls: tools.filter(t => t.startsWith('mcp__nodum')).length,
    nodumConnected: events.find(e => e.type === 'system' && e.subtype === 'init')?.mcp_servers?.some((s: { name: string; status: string }) => s.name === 'nodum' && s.status === 'connected') ?? false,
  };
}

const results: RunResult[] = [];
const committed = new Set(sh('git', ['ls-tree', '-r', '--name-only', '-z', values.ref!], target).split('\0'));
const all = values.tasks ? parseTasks(readFileSync(values.tasks, 'utf-8'), f => committed.has(f)) : TASKS;
const tasks = all.filter(t => !values.only || t.id === values.only);
if (!tasks.length) throw new Error(`No task called ${values.only}`);
if (values.check) {
  prepare(tasks[0], 'with');
  console.log(`${tasks.length} task(s) OK. A full comparison would start Claude ${tasks.length * Number(values.runs) * 2} times.`);
  process.exit(0);
}
console.log(`Results: ${work}\n`);
writeFileSync(join(work, 'meta.json'), JSON.stringify({
  startedAt: new Date().toISOString(), model: values.model, ref: values.ref,
  nodumVersion: JSON.parse(readFileSync(join(REPO, 'packages/mcp/package.json'), 'utf-8')).version,
}));
for (let rep = 0; rep < Number(values.runs); rep++) {
  for (const [i, task] of tasks.entries()) {
    // Alternate which arm goes first, so neither always benefits from a warm prompt cache.
    const arms: Arm[] = (rep + i) % 2 ? ['with', 'without'] : ['without', 'with'];
    for (const arm of arms) {
      const r = runOnce(task, arm, rep);
      results.push(r);
      appendFileSync(join(work, 'results.jsonl'), JSON.stringify(r) + '\n');
      console.log(`${r.task.padEnd(18)} ${arm.padEnd(8)} score=${r.score.toFixed(2)} in=${r.inputTokens} out=${r.outputTokens} $${r.costUsd.toFixed(3)} turns=${r.turns} tools=${r.toolCalls} nodum=${r.nodumCalls}${arm === 'with' ? ` connected=${r.nodumConnected}` : ''} ${(wall(r.wallMs))} ${r.outcome}`);
    }
  }
}
function wall(ms: number): string { return `${Math.round(ms / 1000)}s`; }
const summary = summarize(results);
writeFileSync(join(work, 'summary.md'), summary + '\n');
console.log('\n' + summary);
