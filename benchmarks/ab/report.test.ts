import { describe, it, expect } from 'vitest';
import { current, pairs, render, verdict, type Comparison } from './report.js';
import type { Arm, RunResult } from './grade.js';

const run = (task: string, arm: Arm, rep: number, o: Partial<RunResult> = {}): RunResult => ({
  task, arm, rep, score: 1, outcome: 'success', inputTokens: 100, outputTokens: 10, costUsd: 0.1, turns: 1, wallMs: 1000,
  toolCalls: 1, nodumCalls: arm === 'with' ? 1 : 0, nodumConnected: arm === 'with', ...o,
});
const comparison = (withRun: (task: number) => Partial<RunResult>, tasks = 5, reps = 2): RunResult[] =>
  Array.from({ length: tasks }, (_, t) => Array.from({ length: reps }, (_, r) => [run(`t${t}`, 'without', r), run(`t${t}`, 'with', r, withRun(t))])).flat(2);
const label = (results: RunResult[]) => verdict(pairs(results)).label;

describe('verdict', () => {
  it('needs enough tasks and runs before saying anything', () => {
    expect(label(comparison(() => ({ costUsd: 0.01 }), 1, 10))).toBe('Not enough data yet');
    expect(label(comparison(() => ({ costUsd: 0.01 }), 5, 1))).toBe('Not enough data yet');
  });
  it('follows the rule in the guide', () => {
    expect(label(comparison(() => ({ costUsd: 0.08 })))).toBe('Better');
    expect(label(comparison(() => ({ costUsd: 0.09 })))).toBe('No clear difference');
    expect(label(comparison(() => ({ costUsd: 0.12 })))).toBe('Worse');
    expect(label(comparison(() => ({ costUsd: 0.05, score: 0.9 })))).toBe('Worse');
  });
  it('does not credit savings that come from a single task', () => {
    expect(label(comparison(t => (t === 0 ? { costUsd: 0.001 } : { costUsd: 0.101 })))).toBe('No clear difference');
  });
  it('does not credit nodum for runs that never used it', () => {
    expect(label(comparison(() => ({ costUsd: 0.05, nodumCalls: 0 })))).toBe('No clear difference');
  });
});

describe('report', () => {
  const at = (nodumVersion: string, results = comparison(() => ({}))): Comparison => ({ date: '2026-12-17', model: 'sonnet', nodumVersion, results });
  it('drops runs without a partner', () => {
    expect(pairs([run('a', 'without', 0), run('a', 'with', 0), run('b', 'without', 0)])).toHaveLength(1);
  });
  it('starts a fresh verdict for a new nodum version', () => {
    expect(current([at('1'), at('2'), at('2')])).toHaveLength(2);
  });
  it('escapes project and task names', () => {
    const html = render(new Map([['<img src=x>', [at('1', comparison(() => ({})).map(r => ({ ...r, task: '"><script>x' })))]]]));
    expect(html).not.toContain('<img src=x>');
    expect(html).not.toContain('<script>x');
  });
});
