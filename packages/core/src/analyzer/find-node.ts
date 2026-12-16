import type { Graph, Node } from '../types.js';

const MAX_LISTED = 10;

/**
 * Finds the node a person or an agent means by `ref`: a node id, a file
 * path, or a name. Ids are an internal format nobody can guess, so tools
 * that accept only ids fail on the first natural attempt (spec 085).
 *
 * Tried in order, most specific first:
 *  1. exact node id
 *  2. file path, relative to the project or absolute → that file's node
 *  3. exact name (`buildSmartContext`, `handlers.ts`), if only one node has it
 *
 * Throws when nothing matches, or when a name is shared: picking one of
 * several would give a confident answer about the wrong code.
 */
export function findNode(graph: Graph, ref: string): Node {
  const byId = graph.nodes.find(n => n.id === ref);
  if (byId) return byId;

  const path = ref.trim().replace(/\\/g, '/').replace(/^\.\//, '');
  const files = graph.nodes.filter(n => n.type === 'file');
  const normalized = (n: Node) => n.file.replace(/\\/g, '/');
  const byPath = files.find(n => normalized(n) === path);
  if (byPath) return byPath;

  if (path.startsWith('/') || /^[a-z]:\//i.test(path)) {
    // The graph doesn't store the project's root, so match an absolute path
    // by its longest known ending.
    const [longest] = files.filter(n => path.endsWith(`/${normalized(n)}`)).sort((a, b) => b.file.length - a.file.length);
    if (longest) return longest;
  }

  const named = graph.nodes.filter(n => n.label === ref.trim());
  if (named.length === 1) return named[0];
  if (named.length > 1) {
    const listed = named.slice(0, MAX_LISTED).map(n => `  ${n.id} (${n.type}, ${n.file})`);
    if (named.length > MAX_LISTED) listed.push(`  ... and ${named.length - MAX_LISTED} more`);
    throw new Error(`"${ref}" matches ${named.length} nodes. Use one of these ids:\n${listed.join('\n')}`);
  }

  throw new Error(`Node not found: ${ref}`);
}

/** `findNode`, limited to what similarity comparison works on: files and types have no signature to compare. */
export function findComparableNode(graph: Graph, ref: string): Node {
  const node = findNode(graph, ref);
  if (node.type !== 'function' && node.type !== 'method') {
    throw new Error(`Only functions and methods can be compared, and "${ref}" is a ${node.type}. Pass a function's name or id.`);
  }
  return node;
}
