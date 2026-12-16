import { describe, it, expect } from 'vitest';
import { dependents, filesInCycles, parseTasks } from './tasks.js';
import { gradeFiles, parseAnswer } from './grade.js';

describe('parseAnswer', () => {
  it('takes the last JSON object and normalizes ./ prefixes', () => {
    expect(parseAnswer('e.g. {"files": ["x"]}\nanswer:\n{"files": ["./a.ts", "b.ts"]}')).toEqual(['a.ts', 'b.ts']);
  });
  it('returns null when there is no answer line', () => {
    expect(parseAnswer('It is a.ts')).toBeNull();
  });
});

describe('gradeFiles', () => {
  it('penalizes both missing and extra files', () => {
    expect(gradeFiles(['a', 'b'], ['a', 'b'])).toBe(1);
    expect(gradeFiles(['a'], ['a', 'b'])).toBeCloseTo(2 / 3);
    expect(gradeFiles(['a', 'b', 'c', 'd'], ['a', 'b'])).toBeCloseTo(2 / 3);
    expect(gradeFiles(null, ['a'])).toBe(0);
  });
});

describe('ground truth', () => {
  const graph = new Map([['a', new Set(['b'])], ['b', new Set(['c'])], ['c', new Set(['b'])], ['d', new Set<string>()]]);
  it('separates direct from transitive dependents, excluding the target', () => {
    expect(dependents(graph, 'c', false)).toEqual(['b']);
    expect(dependents(graph, 'c', true)).toEqual(['a', 'b']);
  });
  it('lists only files on a cycle, not files leading into one', () => {
    expect(filesInCycles(graph)).toEqual(['b', 'c']);
  });
});

describe('parseTasks', () => {
  const parse = (tasks: unknown) => parseTasks(JSON.stringify(tasks), f => f === 'src/a.ts');
  const task = { id: 'who-uses-a', prompt: 'Which files use a?', expectedFiles: ['src/a.ts'] };
  it('turns a JSON task into a graded one that asks for the JSON answer line', () => {
    const [parsed] = parse([task]);
    expect(parsed.expected!('')).toEqual(['src/a.ts']);
    expect(parsed.prompt).toContain('{"files": ["..."]}');
  });
  it('rejects mistakes before any run starts', () => {
    expect(() => parse([])).toThrow('non-empty');
    expect(() => parse([task, task])).toThrow('duplicate id');
    expect(() => parse([{ ...task, id: '../x' }])).toThrow('"id"');
    expect(() => parse([{ ...task, expectedFiles: [] }])).toThrow('expectedFiles');
    expect(() => parse([{ ...task, expectedFiles: ['src/gone.ts'] }])).toThrow('src/gone.ts');
  });
});
