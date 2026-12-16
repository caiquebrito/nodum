import { describe, it, expect } from "vitest";
import parser from "./dart.js";
import type { FileInfo } from "../types.js";

function parse(content: string) {
  const file: FileInfo = { path: "lib/a.dart", ext: ".dart", content, hash: "h", mtimeMs: 1, size: content.length };
  return parser.parse(file);
}

async function labels(content: string) {
  const { nodes } = await parse(content);
  return nodes.filter(n => n.type !== "file").map(n => `${n.type}:${n.label}`);
}

describe("DartParser imports", () => {
  it("extracts imports, exports, parts and conditional alternatives, in any quote style", async () => {
    const { imports } = await parse(`
import 'dart:async';
import "package:my_app/user.dart" as u show User;
import 'stub.dart' if (dart.library.io) 'io.dart';
export 'src/x.dart';
part 'a.g.dart';
`);
    expect(imports).toEqual(["dart:async", "package:my_app/user.dart", "stub.dart", "io.dart", "src/x.dart", "a.g.dart"]);
  });

  it("ignores `part of`, which would make every part a two-file cycle", async () => {
    const { imports } = await parse(`part of 'library.dart';\nclass A {}\n`);
    expect(imports).toEqual([]);
  });
});

describe("DartParser types", () => {
  it("extracts every type declaration kind", async () => {
    expect(
      await labels(`
class A {}
sealed class B extends A {}
mixin M on A {}
mixin class MC {}
enum E { x, y }
extension Ext on String {}
extension on int {}
extension type Id(int v) {}
`),
    ).toEqual([
      "class:A", "class:B", "class:M", "class:MC", "enum:E",
      "extension:Ext (extension)", "extension:int (extension)", "class:Id",
    ]);
  });

  it("extracts members from a mixin, extension, enum and extension type", async () => {
    const result = await labels(`
mixin M { void a() {} }
extension X on String { int b() => 1; }
enum E { x; int c() => 1; }
extension type Id(int v) { int d() => v; }
`);
    expect(result.filter(l => l.startsWith("method:"))).toEqual(["method:a", "method:b", "method:c", "method:d"]);
  });
});

describe("DartParser members and functions", () => {
  it("extracts top-level functions and accessors, with line numbers", async () => {
    const { nodes } = await parse(`int f() => 1;\nint get g => 1;\nset g(int v) {}\nexternal int e();\n`);
    expect(nodes.slice(1).map(n => [n.type, n.label, n.line])).toEqual([
      ["function", "f", 1], ["function", "g", 2], ["function", "g=", 3], ["function", "e", 4],
    ]);
  });

  it("keeps constructors with a body, and skips bodiless ones and fields", async () => {
    expect(
      await labels(`
class A {
  const A({this.x = 1});
  A.named(this.x) { init(); }
  factory A.of(int x) => A();
  final int x;
}
`),
    ).toEqual(["class:A", "method:A.named", "method:A.of"]);
  });

  it("gives an abstract method a node but no complexity", async () => {
    const { nodes } = await parse(`abstract class A { void f(); }`);
    const f = nodes.find(n => n.label === "f")!;
    expect(f.type).toBe("method");
    expect(f.complexity).toBeUndefined();
  });

  it("keeps ids distinct for names that normalizeNodeId alone would merge", async () => {
    const { nodes } = await parse(`
class A {
  void load() {}
  void _load() {}
  int get n => 1;
  set n(int v) {}
  operator ==(Object o) => true;
  operator <(A o) => true;
}
`);
    const methods = nodes.filter(n => n.type === "method");
    expect(methods.map(n => n.label)).toEqual(["load", "_load", "n", "n=", "operator ==", "operator <"]);
    expect(new Set(methods.map(n => n.id)).size).toBe(6);
  });
});

describe("DartParser generated code", () => {
  it("keeps `_Foo` and the `_$Foo` that freezed generates beside it as separate nodes", async () => {
    const { nodes } = await parse(`mixin _$Foo {}\nclass _Foo {}\nclass Foo {}\nclass $Foo {}\nclass __$Foo {}\n`);
    expect(new Set(nodes.map(n => n.id)).size).toBe(6);
  });
});

describe("DartParser calls", () => {
  it("links bare same-file calls, including from closures and local functions, but not qualified ones", async () => {
    const { nodes, edges } = await parse(`
void a() { b(); }
void b() { run(() { c(); }); }
void c() { int local() => d(); other.a(); this.b(); }
int d() => 1;
`);
    const label = (id: string) => nodes.find(n => n.id === id)!.label;
    expect(edges.filter(e => e.relation === "calls").map(e => `${label(e.source)}->${label(e.target)}`)).toEqual([
      "a->b", "b->c", "c->d",
    ]);
  });
});

describe("DartParser complexity", () => {
  async function complexityOf(body: string) {
    const { nodes } = await parse(`f(a, b, c) ${body}`);
    const f = nodes.find(n => n.label === "f")!;
    return [f.complexity, f.cognitiveComplexity];
  }

  it("scores branchless code as 1 / 0", async () => {
    expect(await complexityOf(`{ print(a); }`)).toEqual([1, 0]);
  });

  it("counts each boolean operator cyclomatically, and a run of them once cognitively", async () => {
    expect(await complexityOf(`{ if (a && b && c) {} }`)).toEqual([4, 2]);
  });

  it("counts collection-if and collection-for, as used in Flutter build methods", async () => {
    expect(await complexityOf(`=> [if (a) b, for (final x in c) x];`)).toEqual([3, 2]);
  });

  it("counts switch cases but not default, plus ternary and ??", async () => {
    expect(await complexityOf(`{ switch (a) { case 1: break; default: break; } return a ? b : b ?? c; }`)).toEqual([4, 0]);
  });

  it("counts recursion cognitively", async () => {
    expect(await complexityOf(`{ f(a, b, c); }`)).toEqual([1, 1]);
  });
});

describe("DartParser duplicate signals", () => {
  it("hashes renamed copies of the same body identically", async () => {
    const body = (x: string) => `{ final ${x} = load(1); if (${x} > 2) { print(${x}); } for (var i = 0; i < ${x}; i++) { save(i, ${x}); } return ${x}; }`;
    const { nodes } = await parse(`f() ${body("a")}\ng() ${body("b")}\n`);
    const [f, g] = nodes.filter(n => n.type === "function");
    expect(f.duplicateHash).toBeDefined();
    expect(f.duplicateHash).toBe(g.duplicateHash);
  });
});

describe("DartParser error recovery", () => {
  it("still extracts declarations around syntax the grammar doesn't know (Dart 3.10 dot shorthands)", async () => {
    expect(
      await labels(`
class W {
  Widget build() { return Column(mainAxisAlignment: .center, children: []); }
  void after() {}
}
int h() => 1;
`),
    ).toEqual(["class:W", "method:build", "method:after", "function:h"]);
  });

  it("still extracts imports when the grammar gives up on the file (an empty trailing switch case, valid since Dart 3)", async () => {
    const { imports } = await parse(`import 'r.dart';\nclass A { A() : x = 1 { f(); } void g() { switch (r) { case Ok(): f(); case Err(): } } }\n`);
    expect(imports).toEqual(["r.dart"]);
  });
});
