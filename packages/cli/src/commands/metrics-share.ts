/**
 * `nodum metrics --share` (spec 084): prints a usage summary the user can
 * read and choose to post. Nothing here may make a network request.
 */
import { readdir, readFile } from 'fs/promises';
import { join } from 'path';
import { MCP_TOOL_NAMES, type ProjectIndexEntry, type ToolCallMetric } from '@caiquebrito/nodum-core';
import { parseMetricsJsonl, summarizeMetrics } from './metrics.js';

export const SHARE_NOTICE = `Nothing has been sent. This is everything the report contains; read it before posting.
Posting it creates a public GitHub issue under your GitHub account:
https://github.com/caiquebrito/nodum/issues/new?template=usage-report.yml
`;

export interface ShareToolReport {
  tool: string;
  calls: number;
  successRate: number;
  p50Ms: number;
  p95Ms: number;
  meanTokens?: number;
  cacheHitRate?: number;
  truncationRate?: number;
}

export interface ShareReport {
  reportVersion: 1;
  nodumVersion: string;
  node: number;
  platform: string;
  activeDays: number;
  projects: string;
  projectFiles: string;
  tools: ShareToolReport[];
}

export interface ShareInput {
  metrics: ToolCallMetric[];
  /** Synced projects with at least one logged call. */
  projectCount: number;
  largestProjectFiles: number;
  nodumVersion: string;
  nodeVersion: string;
  platform: string;
}

const KNOWN_TOOLS = new Set<string>(MCP_TOOL_NAMES);
const KNOWN_PLATFORMS = new Set(['darwin', 'linux', 'win32']);

const twoDigits = (n: number) => Number(n.toPrecision(2));
const percent = (rate: number) => Math.round(rate * 100);
const projectRange = (n: number) => (n === 0 ? '0' : n === 1 ? '1' : n <= 5 ? '2-5' : '6+');
const fileRange = (n: number) => (n < 100 ? '<100' : n < 1000 ? '100-999' : n < 10_000 ? '1000-9999' : '10000+');

/**
 * Copies listed fields into a new object, one by one. Never spread a log
 * entry (or a summary of one) in here: that's what keeps a field added to
 * `ToolCallMetric` later out of public reports by default.
 */
export function buildShareReport(input: ShareInput): ShareReport {
  // The log is a plain file, so check types rather than trusting them: a
  // string where a number belongs must not be copied through.
  const valid = input.metrics.filter(
    m => typeof m?.tool === 'string' && Number.isFinite(m.durationMs) && (m.approxTokens === undefined || Number.isFinite(m.approxTokens)),
  );
  const days = valid.map(m => new Date(m.timestamp)).filter(d => !Number.isNaN(d.getTime())).map(d => d.toISOString().slice(0, 10));
  const named = valid.map(m => ({ ...m, tool: KNOWN_TOOLS.has(m.tool) ? m.tool : 'other' }));

  return {
    reportVersion: 1,
    nodumVersion: input.nodumVersion,
    node: Number.parseInt(input.nodeVersion.replace(/^v/, ''), 10),
    platform: KNOWN_PLATFORMS.has(input.platform) ? input.platform : 'other',
    activeDays: new Set(days).size,
    projects: projectRange(input.projectCount),
    projectFiles: fileRange(input.largestProjectFiles),
    tools: summarizeMetrics(named).perTool.map(t => ({
      tool: t.tool,
      calls: t.calls,
      successRate: percent(t.successRate),
      p50Ms: twoDigits(t.p50DurationMs),
      p95Ms: twoDigits(t.p95DurationMs),
      ...(t.meanApproxTokens !== null ? { meanTokens: twoDigits(t.meanApproxTokens) } : {}),
      ...(t.cacheHitRate !== null ? { cacheHitRate: percent(t.cacheHitRate) } : {}),
      ...(t.truncationRate !== null ? { truncationRate: percent(t.truncationRate) } : {}),
    })),
  };
}

async function readOrNull(path: string): Promise<string | null> {
  try {
    return await readFile(path, 'utf-8');
  } catch {
    return null;
  }
}

async function readProjectIndex(nodumDataDir: string): Promise<Record<string, ProjectIndexEntry>> {
  try {
    return JSON.parse((await readOrNull(join(nodumDataDir, 'projects.json'))) ?? '{}') ?? {};
  } catch {
    return {};
  }
}

export async function shareMetricsCommand(
  nodumDataDir: string,
  nodumVersion: string,
  options: { projectPath?: string; json?: boolean } = {},
): Promise<void> {
  if (options.projectPath) throw new Error('--share covers all projects together, so it does not take a project path.');
  if (options.json) throw new Error('--share already prints JSON, so it cannot be combined with --json.');

  const index = await readProjectIndex(nodumDataDir);
  const dirs = await readdir(nodumDataDir, { withFileTypes: true }).catch(() => []);

  const metrics: ToolCallMetric[] = [];
  const fileCounts: number[] = [];
  for (const dir of dirs) {
    if (!dir.isDirectory()) continue;
    const raw = await readOrNull(join(nodumDataDir, dir.name, 'logs', 'metrics.jsonl'));
    const parsed = raw === null ? [] : parseMetricsJsonl(raw);
    if (parsed.length === 0) continue;
    metrics.push(...parsed);
    // Only synced projects count: `_unscoped`, and a log created by a call
    // that named a project that doesn't exist, aren't projects.
    if (Object.keys(index).includes(dir.name)) fileCounts.push(Number(index[dir.name]?.stats?.files) || 0);
  }

  if (metrics.length === 0) {
    console.error('No MCP tool calls recorded yet, so there is nothing to share.');
    return;
  }

  const report = buildShareReport({
    metrics,
    projectCount: fileCounts.length,
    largestProjectFiles: Math.max(0, ...fileCounts),
    nodumVersion,
    nodeVersion: process.version,
    platform: process.platform,
  });
  console.error(SHARE_NOTICE);
  console.log(JSON.stringify(report, null, 2));
}
