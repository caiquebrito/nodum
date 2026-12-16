import { readFileSync, readdirSync, existsSync } from 'fs';
import { dirname, join, relative } from 'path';
import ts from 'typescript';

/**
 * Tasks with checkable answers. Expected file sets are computed from the
 * snapshot with the TypeScript scanner, never with nodum itself: grading
 * nodum against its own graph would hide exactly the errors that matter.
 */
export interface Task {
  id: string;
  kind: 'files' | 'fix';
  prompt: string;
  /** For `files`: the exact set of repo-relative paths a correct answer lists. */
  expected?: (root: string) => string[];
  /** For `fix`: a bug planted in the snapshot, and the pre-existing test that detects it. */
  seed?: { file: string; find: string; replace: string };
  test?: { pkg: string; file: string };
}

function sourceFiles(root: string, dir: string): string[] {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap(e => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return e.name === 'node_modules' || e.name === 'dist' ? [] : sourceFiles(root, path);
    return path.endsWith('.ts') ? [path] : [];
  });
}

/** Relative-import graph: file -> files it imports (type-only imports and re-exports included). */
export function importGraph(root: string, dir: string): Map<string, Set<string>> {
  const graph = new Map<string, Set<string>>();
  for (const file of sourceFiles(root, dir)) {
    const { importedFiles } = ts.preProcessFile(readFileSync(join(root, file), 'utf-8'), true, true);
    const targets = importedFiles
      .filter(i => i.fileName.startsWith('.'))
      .map(i => relative(root, join(root, dirname(file), i.fileName.replace(/\.js$/, '.ts'))))
      .filter(t => existsSync(join(root, t)));
    graph.set(file, new Set(targets));
  }
  return graph;
}

export function dependents(graph: Map<string, Set<string>>, target: string, transitive: boolean): string[] {
  const found = new Set<string>();
  const queue = [target];
  while (queue.length) {
    const current = queue.pop()!;
    for (const [file, imports] of graph) {
      if (!imports.has(current) || found.has(file) || file === target) continue;
      found.add(file);
      if (transitive) queue.push(file);
    }
  }
  return [...found].sort();
}

/** Files that can reach themselves by following imports. */
export function filesInCycles(graph: Map<string, Set<string>>): string[] {
  return [...graph.keys()].filter(start => {
    const seen = new Set<string>();
    const queue = [...graph.get(start)!];
    while (queue.length) {
      const current = queue.pop()!;
      if (current === start) return true;
      if (seen.has(current)) continue;
      seen.add(current);
      queue.push(...(graph.get(current) ?? []));
    }
    return false;
  }).sort();
}

const CORE = 'packages/core/src';
const notTest = (f: string) => !f.endsWith('.test.ts');
const FORMAT = 'End your reply with one line of JSON listing repo-relative paths and nothing after it: {"files": ["..."]}';

/**
 * Tasks for another repo, from a JSON array of `{ id, prompt, expectedFiles }`.
 * Everything is checked up front, so a typo fails before any usage is spent.
 */
export function parseTasks(json: string, fileExists: (path: string) => boolean): Task[] {
  const raw: unknown = JSON.parse(json);
  if (!Array.isArray(raw) || raw.length === 0) throw new Error('The tasks file must be a non-empty JSON array');
  const ids = new Set<string>();
  return raw.map((t, i) => {
    const id = t?.id;
    if (typeof id !== 'string' || !/^[\w-]+$/.test(id)) throw new Error(`Task ${i + 1}: "id" must use only letters, numbers, - and _`);
    if (ids.has(id)) throw new Error(`${id}: duplicate id`);
    ids.add(id);
    if (typeof t.prompt !== 'string' || !t.prompt.trim()) throw new Error(`${id}: "prompt" is missing`);
    const files: unknown = t.expectedFiles;
    if (!Array.isArray(files) || files.length === 0 || !files.every(f => typeof f === 'string')) throw new Error(`${id}: "expectedFiles" must be a non-empty list of paths`);
    const missing = files.filter(f => !fileExists(f));
    if (missing.length) throw new Error(`${id}: not in the repo at this commit: ${missing.join(', ')}`);
    return { id, kind: 'files', prompt: `${t.prompt.trim()} ${FORMAT}`, expected: () => [...new Set<string>(files)] };
  });
}

export const TASKS: Task[] = [
  {
    id: 'impact-transitive',
    kind: 'files',
    prompt: `I want to change the signature of something exported from packages/core/src/parser/duplicate-hash.ts. Which non-test files under packages/core/src could be affected, meaning they import it directly or indirectly through other files? Exclude the file itself. ${FORMAT}`,
    expected: root => dependents(importGraph(root, CORE), `${CORE}/parser/duplicate-hash.ts`, true).filter(notTest),
  },
  {
    id: 'direct-dependents',
    kind: 'files',
    prompt: `Which files under packages/core/src, tests included, directly import packages/core/src/parser/import-resolver.ts? ${FORMAT}`,
    expected: root => dependents(importGraph(root, CORE), `${CORE}/parser/import-resolver.ts`, false),
  },
  {
    id: 'import-cycles',
    kind: 'files',
    prompt: `Which files under packages/core/src are part of a circular import? Count type-only imports. ${FORMAT}`,
    expected: root => filesInCycles(importGraph(root, CORE)),
  },
  {
    id: 'locate-behavior',
    kind: 'files',
    prompt: `On some Node versions the CLI restarts its own process with an extra V8 flag to avoid a WebAssembly compiler crash. Which single non-test source file implements the decision and the restart? ${FORMAT}`,
    expected: () => [`${CORE}/runtime/liftoff-respawn.ts`],
  },
  {
    id: 'fix-self-import',
    kind: 'fix',
    prompt: `Bug report: after a sync, some files are reported as importing themselves, which shows up as a one-file circular import. It happens for Kotlin files that import their own companion object members. Find the cause and fix it in the source. Don't edit tests.`,
    seed: {
      file: `${CORE}/graph-gen.ts`,
      find: `        // A specifier resolving back to the importing file itself is never a
        // real cross-file dependency — e.g. Kotlin's \`import Foo.Companion.x\`
        // inside \`Foo.kt\` itself, a normal same-file idiom, not a self-import.
        // Left in, it reads as a trivial "file imports itself" cycle downstream.
        if (targetId === sourceId) continue;
`,
      replace: '',
    },
    test: { pkg: 'packages/core', file: 'src/graph-gen.test.ts' },
  },
];
