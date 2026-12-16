import { describe, it, expect } from "vitest";
import { findNode, findComparableNode } from "./find-node.js";
import type { Graph, Node } from "../types.js";

const node = (id: string, label: string, type: Node["type"], file: string): Node => ({ id, label, type, file, group: "other" });
const graph = {
  project: "p",
  stats: { files: 4, functions: 3, classes: 0, interfaces: 0, edges: 0 },
  nodes: [
    node("src_a_ts", "a.ts", "file", "src/a.ts"),
    node("packages_x_src_a_ts", "a.ts", "file", "packages/x/src/a.ts"),
    node("src_only_ts", "only.ts", "file", "src/only.ts"),
    node("src_a_ts__run", "run", "function", "src/a.ts"),
    node("src_only_ts__run", "run", "function", "src/only.ts"),
    node("src_a_ts__unique", "unique", "function", "src/a.ts"),
  ],
  edges: [],
} as Graph;

describe("findNode", () => {
  it.each([
    ["an id", "src_a_ts__run", "src_a_ts__run"],
    ["a path", "src/a.ts", "src_a_ts"],
    ["a ./ path", "./src/a.ts", "src_a_ts"],
    ["a Windows path", "src\\a.ts", "src_a_ts"],
    ["an absolute path, by its longest ending", "/home/me/p/packages/x/src/a.ts", "packages_x_src_a_ts"],
    ["a unique function name", "unique", "src_a_ts__unique"],
    ["a unique file name", "only.ts", "src_only_ts"],
  ])("accepts %s", (_, ref, id) => {
    expect(findNode(graph, ref).id).toBe(id);
  });

  it("lists the candidates for a shared name instead of picking one", () => {
    expect(() => findNode(graph, "run")).toThrow(/matches 2 nodes[\s\S]*src_a_ts__run \(function, src\/a\.ts\)[\s\S]*src_only_ts__run/);
  });

  it("does not guess from a partial path or name", () => {
    expect(() => findNode(graph, "x/src/a.ts")).toThrow("Node not found: x/src/a.ts");
    expect(() => findNode(graph, "uniq")).toThrow("Node not found: uniq");
  });
});

describe("findComparableNode", () => {
  it("accepts a function and explains why a file can't be compared", () => {
    expect(findComparableNode(graph, "unique").id).toBe("src_a_ts__unique");
    expect(() => findComparableNode(graph, "src/only.ts")).toThrow(/is a file/);
  });
});
