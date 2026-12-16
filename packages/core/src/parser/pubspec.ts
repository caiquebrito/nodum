import { readFile } from 'fs/promises';
import { dirname, join } from 'path';
import { parse as parseYaml } from 'yaml';

/** A Dart package found inside the project: its `pubspec.yaml` name, and the directory holding that file. */
export interface DartPackage {
  name: string;
  /** Relative to the project root; `.` when the pubspec sits at the root itself. */
  root: string;
}

/** The parsed top-level mapping of a `pubspec.yaml`, or null if it's missing, unreadable, or not a valid YAML mapping. */
export async function readPubspec(dir: string): Promise<Record<string, unknown> | null> {
  try {
    const parsed: unknown = parseYaml(await readFile(join(dir, 'pubspec.yaml'), 'utf-8'));
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/**
 * Every Dart package that owns at least one of `dartFilePaths`, found by
 * probing each file's ancestor directories (up to the project root) for a
 * `pubspec.yaml`. Walking up from known files rather than walking the tree
 * again means nested packages (a melos monorepo's `packages/*`, a plugin's
 * `example/`) are covered, and everything file discovery already excluded
 * stays excluded, without a second set of ignore rules.
 */
export async function findDartPackages(projectPath: string, dartFilePaths: Iterable<string>): Promise<DartPackage[]> {
  const candidateDirs = new Set<string>();
  for (const filePath of dartFilePaths) {
    let dir = dirname(filePath);
    while (!candidateDirs.has(dir)) {
      candidateDirs.add(dir);
      dir = dirname(dir); // dirname('.') is '.', which ends the loop at the root
    }
  }

  const packages: DartPackage[] = [];
  for (const root of candidateDirs) {
    const name = (await readPubspec(join(projectPath, root)))?.name;
    if (typeof name === 'string' && name) packages.push({ name, root });
  }
  return packages;
}
