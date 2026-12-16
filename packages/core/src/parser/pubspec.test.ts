import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtemp, mkdir, writeFile, rm } from "fs/promises";
import { tmpdir } from "os";
import { dirname, join } from "path";
import { findDartPackages } from "./pubspec.js";
import { resolveDartImport } from "./import-resolver.js";
import { generateGraph } from "../graph-gen.js";
import { detectStack } from "../analyzer/stack-detector.js";

let dir: string;

async function write(path: string, content: string) {
  await mkdir(dirname(join(dir, path)), { recursive: true });
  await writeFile(join(dir, path), content);
}

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "nodum-dart-"));
  await write("pubspec.yaml", "# comment\nname: 'my_app' # trailing\ndependencies:\n  flutter:\n    sdk: flutter\n");
  await write("lib/main.dart", "import 'dart:io';\nimport 'package:http/http.dart';\nimport 'package:my_app/src/user.dart';\nimport 'package:core_utils/utils.dart';\nvoid main() {}\n");
  await write("lib/src/user.dart", "import '../main.dart';\nclass User {}\n");
  // A local file that a suffix match would wrongly pick for package:http/http.dart.
  await write("lib/http.dart", "class NotTheHttpPackage {}\n");
  await write("packages/core_utils/pubspec.yaml", "name: core_utils\n");
  await write("packages/core_utils/lib/utils.dart", "export 'src/impl.dart';\n");
  await write("packages/core_utils/lib/src/impl.dart", "int impl() => 1;\n");
  await write("packages/broken/pubspec.yaml", "name: [unclosed\n");
  await write("packages/broken/lib/b.dart", "import 'package:broken/c.dart';\n");
});

afterAll(() => rm(dir, { recursive: true, force: true }));

describe("findDartPackages", () => {
  it("finds root and nested packages, and skips an invalid pubspec", async () => {
    const packages = await findDartPackages(dir, ["lib/main.dart", "packages/core_utils/lib/src/impl.dart", "packages/broken/lib/b.dart"]);
    expect(packages).toHaveLength(2);
    expect(packages).toEqual(expect.arrayContaining([{ name: "my_app", root: "." }, { name: "core_utils", root: join("packages", "core_utils") }]));
  });
});

describe("resolveDartImport", () => {
  it("prefers the importing file's own package when two pubspecs share a name", () => {
    const files = new Map([["a/lib/x.dart", "A"], ["b/lib/x.dart", "B"]]);
    const packages = [{ name: "dup", root: "a" }, { name: "dup", root: "b" }];
    expect(resolveDartImport("package:dup/x.dart", "b/lib/main.dart", files, packages)).toEqual(["B"]);
    expect(resolveDartImport("package:dup/x.dart", "a/test/t.dart", files, packages)).toEqual(["A"]);
  });
});

describe("generateGraph — Dart projects", () => {
  const expected = [
    "lib/main.dart -> lib/src/user.dart",
    "lib/main.dart -> packages/core_utils/lib/utils.dart",
    "lib/src/user.dart -> lib/main.dart",
    "packages/core_utils/lib/utils.dart -> packages/core_utils/lib/src/impl.dart",
  ];
  const importsOf = ({ graph }: Awaited<ReturnType<typeof generateGraph>>) => {
    const fileOf = new Map(graph.nodes.map(n => [n.id, n.file]));
    return graph.edges.filter(e => e.relation === "imports").map(e => `${fileOf.get(e.source)} -> ${fileOf.get(e.target)}`).sort();
  };

  it("resolves package:, relative and cross-package imports, and leaves SDK and pub imports unresolved", async () => {
    expect(importsOf(await generateGraph(dir))).toEqual(expected);
  });

  it("resolves package: imports on an incremental sync too", async () => {
    const full = await generateGraph(dir);
    await write("lib/main.dart", "import 'package:my_app/src/user.dart';\nimport 'package:core_utils/utils.dart';\nvoid main() { print(1); }\n");
    const incremental = await generateGraph(dir, { previousGraph: full.graph, previousFiles: full.files });
    expect(importsOf(incremental)).toEqual(expected);
  });
});

describe("detectStack — Dart/Flutter", () => {
  it("reports Dart and Flutter from pubspec.yaml", async () => {
    const stack = await detectStack(dir);
    expect(stack.languages).toContain("Dart");
    expect(stack.frameworks).toContain("Flutter");
  });
});
