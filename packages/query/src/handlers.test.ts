import { describe, it, expect, vi, beforeEach } from "vitest";
// Test-only: `@modelcontextprotocol/sdk` is a devDependency of this package
// (spec 071), never a runtime one — `handlers.ts` itself has no import of
// it (see its local `TextContent` type). This schema import exists purely
// to keep asserting, from outside `packages/mcp`, that error results stay
// shaped as a valid MCP `CallToolResult` even though this package no longer
// needs the SDK to produce that shape.
import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";
import { homedir } from "os";
import { join } from "path";
import { globalGraphCache } from "./graph-cache.js";

const readFileMock = vi.fn();
const writeFileMock = vi.fn().mockResolvedValue(undefined);
const mkdirMock = vi.fn().mockResolvedValue(undefined);
vi.mock("fs/promises", () => ({
  readFile: (...args: unknown[]) => readFileMock(...args),
  writeFile: (...args: unknown[]) => writeFileMock(...args),
  mkdir: (...args: unknown[]) => mkdirMock(...args),
}));

const graph = {
  project: "proj",
  stats: { files: 3, functions: 0, classes: 0, interfaces: 0, edges: 2 },
  nodes: [
    { id: "a", label: "a.ts", type: "file", file: "a.ts", group: "other" },
    { id: "b", label: "b.ts", type: "file", file: "b.ts", group: "other" },
    { id: "c", label: "c.ts", type: "file", file: "c.ts", group: "other" },
  ],
  edges: [
    { source: "a", target: "b", relation: "imports" },
    { source: "b", target: "c", relation: "imports" },
  ],
};

describe("handleGetGraph — spec 036 optional stats lines", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    globalGraphCache.clear();
  });

  it("omits struct/enum/protocol/extension lines entirely for a project with none of them", async () => {
    readFileMock.mockResolvedValue(JSON.stringify(graph));
    const { handleGetGraph } = await import("./handlers.js");
    const result = await handleGetGraph("proj");

    const text = (result as { content: { text: string }[] }).content[0].text;
    expect(text).not.toContain("Structs");
    expect(text).not.toContain("Enums");
    expect(text).not.toContain("Protocols");
    expect(text).not.toContain("Extensions");
  });

  it("includes only the non-zero new-type lines for a mixed Swift-ish project", async () => {
    const swiftyGraph = {
      ...graph,
      stats: { ...graph.stats, structs: 2, enums: 0, protocols: 1, extensions: 0 },
      nodes: [
        ...graph.nodes,
        { id: "s1", label: "S", type: "struct", file: "a.swift", group: "other" },
        { id: "s2", label: "S2", type: "struct", file: "a.swift", group: "other" },
        { id: "p1", label: "P", type: "protocol", file: "a.swift", group: "other" },
      ],
    };
    readFileMock.mockResolvedValue(JSON.stringify(swiftyGraph));
    const { handleGetGraph } = await import("./handlers.js");
    const result = await handleGetGraph("proj");

    const text = (result as { content: { text: string }[] }).content[0].text;
    expect(text).toContain("Structs: 2");
    expect(text).toContain("Protocols: 1");
    expect(text).not.toContain("Enums");
    expect(text).not.toContain("Extensions");
  });
});

describe("handleSearch — spec 041 typeFilter/tokenBudget wiring", () => {
  const mixedTypeGraph = {
    project: "proj",
    stats: { files: 1, functions: 1, classes: 1, interfaces: 0, edges: 0 },
    nodes: [
      { id: "auth.ts", label: "auth.ts", type: "file", file: "auth.ts", group: "service" },
      { id: "auth.ts__login", label: "login", type: "function", file: "auth.ts", group: "service" },
      { id: "auth.ts__Login", label: "Login", type: "class", file: "auth.ts", group: "service" },
    ],
    edges: [],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    globalGraphCache.clear();
    readFileMock.mockResolvedValue(JSON.stringify(mixedTypeGraph));
  });

  it("actually filters by type through the real handler dispatch path (previously a dead, ignored parameter)", async () => {
    const { handleSearch } = await import("./handlers.js");
    const result = await handleSearch("proj", "login", "interface");

    const text = (result as { content: { text: string }[] }).content[0].text;
    expect(text).toContain("No nodes found");
  });

  it("threads a token budget through to buildSmartContext", async () => {
    const { handleSearch } = await import("./handlers.js");
    const result = await handleSearch("proj", "login", undefined, 1);

    const text = (result as { content: { text: string }[] }).content[0].text;
    // A budget of 1 token is far too small for the full response — the
    // single-highest-priority-section-always-included rule still applies,
    // so this shouldn't error, just produce a short, real response.
    expect((result as any).isError).toBeFalsy();
    expect(text.length).toBeGreaterThan(0);
  });
});

describe("handleTraceImpact", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    globalGraphCache.clear();
    readFileMock.mockResolvedValue(JSON.stringify(graph));
  });

  it("returns a formatted, distance-grouped summary for a node with transitive dependents", async () => {
    const { handleTraceImpact } = await import("./handlers.js");
    const result = await handleTraceImpact("proj", "c");

    expect((result as any).isError).toBeFalsy();
    const text = (result as { content: { text: string }[] }).content[0].text;
    expect(text).toContain("2 files");
    expect(text).toContain("b.ts");
    expect(text).toContain("a.ts");
  });

  it("returns a clear 'no dependents' message for a node nothing depends on", async () => {
    const { handleTraceImpact } = await import("./handlers.js");
    const result = await handleTraceImpact("proj", "a");

    const text = (result as { content: { text: string }[] }).content[0].text;
    expect(text).toContain("No files depend on");
  });

  it("returns an error for a nonexistent node id", async () => {
    const { handleTraceImpact } = await import("./handlers.js");
    const result = await handleTraceImpact("proj", "nonexistent");

    expect(result).toEqual({ content: [{ type: "text", text: "Node not found: nonexistent" }], isError: true });
  });

  it("returns a protocol-valid CallToolResult on error (spec 050)", async () => {
    const { handleTraceImpact } = await import("./handlers.js");
    const result = await handleTraceImpact("proj", "nonexistent");

    expect(() => CallToolResultSchema.parse(result)).not.toThrow();
  });
});

describe("node arguments accept a file path (spec 085)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    globalGraphCache.clear();
    readFileMock.mockResolvedValue(JSON.stringify(graph));
  });

  it("gives the same answer for a path as for the node's id", async () => {
    const { handleTraceImpact, handleGetDeps, handleGetNode } = await import("./handlers.js");
    expect(await handleTraceImpact("proj", "c.ts")).toEqual(await handleTraceImpact("proj", "c"));
    expect(await handleGetDeps("proj", "c.ts", "incoming")).toEqual(await handleGetDeps("proj", "c", "incoming"));
    expect(await handleGetNode("proj", "c.ts")).toEqual(await handleGetNode("proj", "c"));
  });

  it("get_node reports an unknown node as an error", async () => {
    const { handleGetNode } = await import("./handlers.js");
    expect((await handleGetNode("proj", "nope") as { isError?: boolean }).isError).toBe(true);
  });
});

describe("handleFindBottlenecks", () => {
  const graphWithScores = {
    ...graph,
    nodes: [
      ...graph.nodes,
      { id: "c__f", label: "f", type: "function", file: "c.ts", group: "other", complexity: 5 },
    ],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    globalGraphCache.clear();
    readFileMock.mockResolvedValue(JSON.stringify(graphWithScores));
  });

  it("returns a formatted ranked summary", async () => {
    const { handleFindBottlenecks } = await import("./handlers.js");
    const result = await handleFindBottlenecks("proj");

    expect((result as any).isError).toBeFalsy();
    const text = (result as { content: { text: string }[] }).content[0].text;
    expect(text).toContain("Bottlenecks");
    expect(text).toContain("c.ts");
    expect(text).toContain("complexity=5");
  });

  it("returns a clear 'none found' message when no function is scored", async () => {
    readFileMock.mockResolvedValue(JSON.stringify(graph));
    const { handleFindBottlenecks } = await import("./handlers.js");
    const result = await handleFindBottlenecks("proj");

    const text = (result as { content: { text: string }[] }).content[0].text;
    expect(text).toContain("No scored functions found");
  });
});

describe("handleExplainArchitecture", () => {
  const layeredGraph = {
    project: "proj",
    stats: { files: 2, functions: 0, classes: 0, interfaces: 0, edges: 1 },
    nodes: [
      { id: "a", label: "List.tsx", type: "file", file: "src/ui/List.tsx", group: "ui" },
      { id: "b", label: "repo.ts", type: "file", file: "src/db/repo.ts", group: "repo" },
    ],
    edges: [{ source: "a", target: "b", relation: "imports" }],
  };

  function mockFiles(projectsJson: unknown, nodumrc: object | null) {
    readFileMock.mockImplementation((path: string) => {
      if (path.endsWith("graph.json")) return Promise.resolve(JSON.stringify(layeredGraph));
      if (path.endsWith("projects.json")) return Promise.resolve(JSON.stringify(projectsJson));
      if (path.endsWith(".nodumrc.json")) {
        if (nodumrc === null) return Promise.reject(new Error("ENOENT"));
        return Promise.resolve(JSON.stringify(nodumrc));
      }
      return Promise.reject(new Error(`unexpected path: ${path}`));
    });
  }

  beforeEach(() => {
    vi.clearAllMocks();
    globalGraphCache.clear();
  });

  it("reports layers and dependencies with a 'not configured' message when no rules exist", async () => {
    mockFiles({ proj: { name: "proj", path: "/src/proj" } }, null);
    const { handleExplainArchitecture } = await import("./handlers.js");
    const result = await handleExplainArchitecture("proj");

    const text = (result as { content: { text: string }[] }).content[0].text;
    expect(text).toContain("ui");
    expect(text).toContain("repo");
    expect(text).toContain("ui → repo  1 imports");
    expect(text).toContain("none configured");
  });

  it("includes violations automatically when the project has configured architecture rules", async () => {
    mockFiles(
      { proj: { name: "proj", path: "/src/proj" } },
      { architecture: { rules: [{ from: "ui", to: "repo" }] } },
    );
    const { handleExplainArchitecture } = await import("./handlers.js");
    const result = await handleExplainArchitecture("proj");

    const text = (result as { content: { text: string }[] }).content[0].text;
    expect(text).toContain("Architecture rules: 1 configured");
    expect(text).toContain("Violations: 1 found");
    expect(text).toContain("src/ui/List.tsx");
  });
});

describe("handleFindSimilarCode", () => {
  const graphWithDuplicates = {
    project: "proj",
    stats: { files: 2, functions: 2, classes: 0, interfaces: 0, edges: 0 },
    nodes: [
      { id: "a", label: "validateUserInput", type: "function", file: "a.ts", group: "other", duplicateHash: "h1" },
      { id: "b", label: "validateOrderInput", type: "function", file: "b.ts", group: "other", duplicateHash: "h1" },
    ],
    edges: [],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    globalGraphCache.clear();
    readFileMock.mockResolvedValue(JSON.stringify(graphWithDuplicates));
  });

  it("returns a formatted match list", async () => {
    const { handleFindSimilarCode } = await import("./handlers.js");
    const result = await handleFindSimilarCode("proj", "a");

    const text = (result as { content: { text: string }[] }).content[0].text;
    expect(text).toContain("validateUserInput");
    expect(text).toContain("validateOrderInput");
    expect(text).toContain("1 match");
  });

  it("returns a clear 'no similar code' message when there's no match", async () => {
    readFileMock.mockResolvedValue(JSON.stringify({ ...graphWithDuplicates, nodes: graphWithDuplicates.nodes.slice(0, 1) }));
    const { handleFindSimilarCode } = await import("./handlers.js");
    const result = await handleFindSimilarCode("proj", "validateUserInput");

    const text = (result as { content: { text: string }[] }).content[0].text;
    expect(text).toContain("No similar code found");
  });

  it("reports an unknown node as an error, not as having no similar code (spec 085)", async () => {
    const { handleFindSimilarCode } = await import("./handlers.js");
    const result = await handleFindSimilarCode("proj", "nonexistent");

    expect(result).toEqual({ content: [{ type: "text", text: "Node not found: nonexistent" }], isError: true });
  });

  it("threads an optional threshold through to findSimilarCode (spec 048)", async () => {
    const { handleFindSimilarCode } = await import("./handlers.js");
    const result = await handleFindSimilarCode("proj", "a", 0.5);

    const text = (result as { content: { text: string }[] }).content[0].text;
    expect(text).toContain("threshold 0.5");
  });
});

describe("handleSuggestRefactoring", () => {
  const cyclicGraph = {
    project: "proj",
    stats: { files: 2, functions: 0, classes: 0, interfaces: 0, edges: 2 },
    nodes: [
      { id: "a", label: "a.ts", type: "file", file: "a.ts", group: "ui" },
      { id: "b", label: "b.ts", type: "file", file: "b.ts", group: "repo" },
    ],
    edges: [
      { source: "a", target: "b", relation: "imports" },
      { source: "b", target: "a", relation: "imports" },
    ],
  };

  function mockFiles(projectsJson: unknown, nodumrc: object | null) {
    readFileMock.mockImplementation((path: string) => {
      if (path.endsWith("graph.json")) return Promise.resolve(JSON.stringify(cyclicGraph));
      if (path.endsWith("projects.json")) return Promise.resolve(JSON.stringify(projectsJson));
      if (path.endsWith(".nodumrc.json")) {
        if (nodumrc === null) return Promise.reject(new Error("ENOENT"));
        return Promise.resolve(JSON.stringify(nodumrc));
      }
      return Promise.reject(new Error(`unexpected path: ${path}`));
    });
  }

  beforeEach(() => {
    vi.clearAllMocks();
    globalGraphCache.clear();
  });

  it("returns a formatted, category-grouped suggestion list without architecture rules", async () => {
    mockFiles({ proj: { name: "proj", path: "/src/proj" } }, null);
    const { handleSuggestRefactoring } = await import("./handlers.js");
    const result = await handleSuggestRefactoring("proj");

    const text = (result as { content: { text: string }[] }).content[0].text;
    expect(text).toContain("CYCLE");
    expect(text).not.toContain("ARCHITECTURE-VIOLATION");
  });

  it("includes architecture-violation suggestions when the project has configured rules", async () => {
    mockFiles(
      { proj: { name: "proj", path: "/src/proj" } },
      { architecture: { rules: [{ from: "ui", to: "repo" }] } },
    );
    const { handleSuggestRefactoring } = await import("./handlers.js");
    const result = await handleSuggestRefactoring("proj");

    const text = (result as { content: { text: string }[] }).content[0].text;
    expect(text).toContain("ARCHITECTURE-VIOLATION");
  });
});

describe("handleAnalyzeFile", () => {
  const bigFileGraph = {
    project: "proj",
    stats: { files: 1, functions: 30, classes: 0, interfaces: 0, edges: 0 },
    nodes: [
      { id: "big.ts", label: "big.ts", type: "file", file: "big.ts", group: "other" },
      ...Array.from({ length: 30 }, (_, i) => ({
        id: `big.ts__fn${i}`,
        label: `fn${i}`,
        type: "function",
        file: "big.ts",
        group: "other",
      })),
    ],
    edges: [],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    globalGraphCache.clear();
    readFileMock.mockResolvedValue(JSON.stringify(bigFileGraph));
  });

  it("caps the member list and shows an '... and N more' suffix for a file with many members", async () => {
    const { handleAnalyzeFile } = await import("./handlers.js");
    const result = await handleAnalyzeFile("proj", "big.ts");

    const text = (result as { content: { text: string }[] }).content[0].text;
    expect(text).toContain("... and 10 more");
    expect(text).toContain("fn0");
    expect(text).not.toContain("fn29");
  });

  it("shows no truncation suffix when member count is within the cap", async () => {
    readFileMock.mockResolvedValue(JSON.stringify(graph));
    const { handleAnalyzeFile } = await import("./handlers.js");
    const result = await handleAnalyzeFile("proj", "a.ts");

    const text = (result as { content: { text: string }[] }).content[0].text;
    expect(text).not.toContain("more");
  });
});

describe("handleExpandCluster", () => {
  const bigClusterGraph = {
    project: "proj",
    stats: { files: 30, functions: 0, classes: 0, interfaces: 0, edges: 0 },
    nodes: Array.from({ length: 30 }, (_, i) => ({
      id: `n${i}`,
      label: `n${i}.ts`,
      type: "file",
      file: `n${i}.ts`,
      group: "other",
    })),
    edges: [],
    clusters: [
      {
        id: "cluster-1",
        label: "Big Cluster",
        summary: "a big cluster",
        types: ["file"],
        externalDeps: Array.from({ length: 25 }, (_, i) => `ext${i}`),
        nodeIds: Array.from({ length: 30 }, (_, i) => `n${i}`),
      },
    ],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    globalGraphCache.clear();
    readFileMock.mockResolvedValue(JSON.stringify(bigClusterGraph));
  });

  it("caps member nodes and external deps with '... and N more' suffixes", async () => {
    const { handleExpandCluster } = await import("./handlers.js");
    const result = await handleExpandCluster("proj", "cluster-1");

    const text = (result as { content: { text: string }[] }).content[0].text;
    expect(text).toContain("... and 10 more"); // 30 members - 20 cap
    expect(text).toContain("... and 5 more"); // 25 externalDeps - 20 cap
  });
});

// A real in-memory file store, not a one-shot mockResolvedValue — writeFile
// persists into the same map readFile reads from, so these tests exercise a
// real append-then-read-back round trip (spec 082) rather than just
// asserting the handlers call the right functions.
function makeFileStore(initial: Record<string, string> = {}) {
  const store = new Map(Object.entries(initial));
  readFileMock.mockImplementation(async (path: string) => {
    if (store.has(path)) return store.get(path)!;
    const err = new Error("ENOENT") as NodeJS.ErrnoException;
    err.code = "ENOENT";
    throw err;
  });
  writeFileMock.mockImplementation(async (path: string, content: string) => {
    store.set(path, content);
  });
  return store;
}

describe("handleAddNote / handleGetNotes (spec 082)", () => {
  const nodumDataDir = join(homedir(), ".nodum");
  const projectsJsonPath = join(nodumDataDir, "projects.json");
  const memoryDir = join(nodumDataDir, "proj", "memory");
  const decisionsPath = join(memoryDir, "DECISIONS.md");
  const claudePath = "/repo/proj/CLAUDE.md";

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns an error for an unknown project without touching the filesystem", async () => {
    makeFileStore({ [projectsJsonPath]: JSON.stringify({}) });
    const { handleAddNote } = await import("./handlers.js");
    const result = (await handleAddNote("ghost-project", "a note")) as {
      content: { text: string }[];
      isError?: boolean;
    };

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("Unknown project");
    expect(writeFileMock).not.toHaveBeenCalled();
  });

  it("appends a note and the single most recent note round-trips through get_notes", async () => {
    makeFileStore({
      [projectsJsonPath]: JSON.stringify({ proj: { path: "/repo/proj" } }),
    });
    const { handleAddNote, handleGetNotes } = await import("./handlers.js");

    const addResult = (await handleAddNote("proj", "closed spec 079, not viable")) as {
      content: { text: string }[];
    };
    expect(addResult.content[0].text).toContain('Noted for "proj"');

    const getResult = (await handleGetNotes("proj")) as { content: { text: string }[] };
    expect(getResult.content[0].text).toContain("closed spec 079, not viable");
  });

  it("persists DECISIONS.md under the project's own memory directory", async () => {
    const store = makeFileStore({
      [projectsJsonPath]: JSON.stringify({ proj: { path: "/repo/proj" } }),
    });
    const { handleAddNote } = await import("./handlers.js");
    await handleAddNote("proj", "a note");

    expect(store.has(decisionsPath)).toBe(true);
  });

  it("surfaces only the single latest note into CLAUDE.md, not the full history", async () => {
    const store = makeFileStore({
      [projectsJsonPath]: JSON.stringify({ proj: { path: "/repo/proj" } }),
    });
    const { handleAddNote } = await import("./handlers.js");
    await handleAddNote("proj", "first note");
    await handleAddNote("proj", "second note");

    const claudeMd = store.get(claudePath) ?? "";
    expect(claudeMd).toContain("second note");
    expect(claudeMd).not.toContain("first note");
  });

  it("get_notes reports no notes yet for a project with none recorded", async () => {
    const { handleGetNotes } = await import("./handlers.js");
    const result = (await handleGetNotes("empty-project")) as { content: { text: string }[] };
    expect(result.content[0].text).toContain("No notes recorded yet");
  });
});
