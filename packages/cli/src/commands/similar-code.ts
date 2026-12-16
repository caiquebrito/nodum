import { resolve, basename } from 'path';
import { readFile } from 'fs/promises';
import type { Graph } from '@caiquebrito/nodum-core';
import { findComparableNode, findSimilarCode } from '@caiquebrito/nodum-core';

export interface SimilarCodeOptions {
  json?: boolean;
  threshold?: number;
  limit?: number;
}

export async function similarCodeCommand(
  projectPath: string,
  nodeRef: string,
  nodumDataDir: string,
  options: SimilarCodeOptions = {},
): Promise<void> {
  const projectName = basename(resolve(projectPath));
  const graphPath = `${nodumDataDir}/${projectName}/graph/graph.json`;

  let graph: Graph;
  try {
    graph = JSON.parse(await readFile(graphPath, 'utf-8'));
  } catch {
    throw new Error(`No synced graph found for "${projectName}". Run \`nodum sync\` first.`);
  }

  const node = findComparableNode(graph, nodeRef);
  const result = findSimilarCode(graph, node.id, { threshold: options.threshold, limit: options.limit });

  if (options.json) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  const label = node.label;

  if (result.matches.length === 0) {
    console.log(`✅ No similar code found for ${label} (threshold ${result.threshold})`);
    return;
  }

  console.log(`🧬 Code similar to ${label}: ${result.matches.length} match${result.matches.length === 1 ? '' : 'es'} (threshold ${result.threshold})\n`);
  result.matches.forEach(m => {
    const pct = Math.round(m.similarity * 100);
    console.log(`  - ${m.label} (${m.file})  ${pct}% (${m.kind})`);
  });
}
