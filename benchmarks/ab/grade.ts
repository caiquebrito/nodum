export type Arm = 'with' | 'without';

export interface RunResult {
  task: string;
  arm: Arm;
  rep: number;
  /** 0-1: set F1 for file lists, pass/fail for fixes. */
  score: number;
  outcome: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  turns: number;
  wallMs: number;
  toolCalls: number;
  nodumCalls: number;
  nodumConnected: boolean;
}

/** The file list from the last `{"files": [...]}` in a reply, or null if there is none. */
export function parseAnswer(reply: string): string[] | null {
  const last = [...reply.matchAll(/\{\s*"files"\s*:\s*\[[^\]]*\]\s*\}/g)].pop();
  if (!last) return null;
  try {
    return (JSON.parse(last[0]).files as string[]).map(f => f.replace(/^\.\//, ''));
  } catch {
    return null;
  }
}

/** F1 over the two sets: both missing files and wrongly listed ones cost points. */
export function gradeFiles(answer: string[] | null, expected: string[]): number {
  if (!answer) return 0;
  const got = new Set(answer);
  const hits = expected.filter(f => got.has(f)).length;
  return hits === 0 ? 0 : (2 * hits) / (got.size + expected.length);
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

export function summarize(results: RunResult[]): string {
  const metrics: [string, (r: RunResult) => number, number][] = [
    ['score', r => r.score, 2],
    ['input tokens', r => r.inputTokens, 0],
    ['output tokens', r => r.outputTokens, 0],
    ['cost (USD, API list price)', r => r.costUsd, 3],
    ['turns', r => r.turns, 1],
    ['seconds', r => r.wallMs / 1000, 0],
  ];
  const lines = ['| task | metric | without | with | change |', '|---|---|---|---|---|'];
  for (const task of [...new Set(results.map(r => r.task)), 'ALL']) {
    const of = (arm: Arm) => results.filter(r => r.arm === arm && (task === 'ALL' || r.task === task));
    if (!of('with').length || !of('without').length) continue;
    for (const [name, get, digits] of metrics) {
      const [a, b] = [mean(of('without').map(get)), mean(of('with').map(get))];
      const change = name === 'score' ? (b - a).toFixed(2) : `${b >= a ? '+' : ''}${(((b - a) / a) * 100).toFixed(0)}%`;
      lines.push(`| ${task} | ${name} | ${a.toFixed(digits)} | ${b.toFixed(digits)} | ${change} |`);
    }
  }
  const withArm = results.filter(r => r.arm === 'with');
  lines.push('', `Runs with nodum available that used it: ${withArm.filter(r => r.nodumCalls > 0).length} of ${withArm.length}`);
  return lines.join('\n');
}
