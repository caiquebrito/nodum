import { describe, it, expect, vi, beforeEach } from "vitest";

// index.ts registers 14 tools on a real `McpServer` instance via
// `registerTool()` and calls `main()` (which connects a real stdio
// transport) at module load. This test captures each tool's registered
// callback via a mocked `McpServer`/transport instead of spawning a real
// process (that's covered separately by this spec's real end-to-end
// verification) — mirroring spec 054's approach, adapted for spec 057's
// registerTool migration (there's no longer a single pair of request
// handlers to capture; each tool gets its own callback instead).
const { registeredTools, connectMock } = vi.hoisted(() => ({
  registeredTools: new Map<string, { config: Record<string, unknown>; callback: (...args: any[]) => any }>(),
  connectMock: vi.fn(async (_transport?: unknown) => {}),
}));

vi.mock("@modelcontextprotocol/sdk/server/mcp.js", () => {
  class McpServer {
    constructor(_info: unknown, _options: unknown) {}
    registerTool(name: string, config: Record<string, unknown>, cb: (...args: any[]) => any) {
      registeredTools.set(name, { config, callback: cb });
      return { name };
    }
    connect(transport: unknown) {
      return connectMock(transport);
    }
  }
  return { McpServer };
});

vi.mock("@modelcontextprotocol/sdk/server/stdio.js", () => {
  class StdioServerTransport {}
  return { StdioServerTransport };
});

const {
  handleSyncMock,
  handleStatusMock,
  handleGetGraphMock,
  handleGetNodeMock,
  handleSearchMock,
  handleGetDepsMock,
  handleAnalyzeFileMock,
  handleExpandClusterMock,
  handleTraceImpactMock,
  handleFindBottlenecksMock,
  handleExplainArchitectureMock,
  handleFindSimilarCodeMock,
  handleSuggestRefactoringMock,
} = vi.hoisted(() => ({
  handleSyncMock: vi.fn(),
  handleStatusMock: vi.fn(),
  handleGetGraphMock: vi.fn(),
  handleGetNodeMock: vi.fn(),
  handleSearchMock: vi.fn(),
  handleGetDepsMock: vi.fn(),
  handleAnalyzeFileMock: vi.fn(),
  handleExpandClusterMock: vi.fn(),
  handleTraceImpactMock: vi.fn(),
  handleFindBottlenecksMock: vi.fn(),
  handleExplainArchitectureMock: vi.fn(),
  handleFindSimilarCodeMock: vi.fn(),
  handleSuggestRefactoringMock: vi.fn(),
}));

vi.mock("@caiquebrito/nodum-query", () => ({
  handleSync: handleSyncMock,
  handleStatus: handleStatusMock,
  handleGetGraph: handleGetGraphMock,
  handleGetNode: handleGetNodeMock,
  handleSearch: handleSearchMock,
  handleGetDeps: handleGetDepsMock,
  handleAnalyzeFile: handleAnalyzeFileMock,
  handleExpandCluster: handleExpandClusterMock,
  handleTraceImpact: handleTraceImpactMock,
  handleFindBottlenecks: handleFindBottlenecksMock,
  handleExplainArchitecture: handleExplainArchitectureMock,
  handleFindSimilarCode: handleFindSimilarCodeMock,
  handleSuggestRefactoring: handleSuggestRefactoringMock,
  NODUM_DATA_DIR: "/tmp/nodum-index-test",
}));

const { appendMetricsLogMock } = vi.hoisted(() => ({ appendMetricsLogMock: vi.fn() }));

vi.mock("@caiquebrito/nodum-core", () => ({
  checkLatestVersion: vi.fn(async () => null),
  formatUpdateNotice: vi.fn(() => ""),
  appendMetricsLog: appendMetricsLogMock,
  countTokens: (text: string) => text.length,
  ensureLiftoffOnly: vi.fn(),
}));

const OK_RESULT = { content: [{ type: "text" as const, text: "ok" }] };

const EXPECTED_TOOL_NAMES = [
  "sync_project",
  "project_status",
  "get_graph",
  "get_node",
  "search_graph",
  "get_dependencies",
  "get_dependents",
  "analyze_file",
  "expand_cluster",
  "trace_impact",
  "find_bottlenecks",
  "explain_architecture",
  "find_similar_code",
  "suggest_refactoring",
  "add_note",
  "get_notes",
];

async function loadIndex() {
  vi.resetModules();
  registeredTools.clear();
  await import("./index.js");
  return registeredTools;
}

describe("mcp index.ts (spec 057 — registerTool migration)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("registers all 16 tools with zod inputSchemas", async () => {
    const tools = await loadIndex();
    const core = await vi.importActual<typeof import("@caiquebrito/nodum-core")>("@caiquebrito/nodum-core");
    expect(core.MCP_TOOL_NAMES).toEqual(EXPECTED_TOOL_NAMES);
    expect([...tools.keys()]).toEqual(EXPECTED_TOOL_NAMES);
    for (const name of EXPECTED_TOOL_NAMES) {
      expect(tools.get(name)!.config.inputSchema).toBeTypeOf("object");
      expect(tools.get(name)!.config.description).toBeTypeOf("string");
    }
  });

  it("dispatches get_node to handleGetNode with the right arguments", async () => {
    const tools = await loadIndex();
    handleGetNodeMock.mockResolvedValue(OK_RESULT);

    await tools.get("get_node")!.callback({ project_name: "proj", node_id: "n1" });

    expect(handleGetNodeMock).toHaveBeenCalledWith("proj", "n1");
  });

  it("dispatches get_dependencies/get_dependents to handleGetDeps with the right direction", async () => {
    const tools = await loadIndex();
    handleGetDepsMock.mockResolvedValue(OK_RESULT);

    await tools.get("get_dependencies")!.callback({ project_name: "proj", node_id: "n1" });
    expect(handleGetDepsMock).toHaveBeenLastCalledWith("proj", "n1", "outgoing");

    await tools.get("get_dependents")!.callback({ project_name: "proj", node_id: "n1" });
    expect(handleGetDepsMock).toHaveBeenLastCalledWith("proj", "n1", "incoming");
  });

  it("catches a thrown handler error and returns isError with the error text", async () => {
    const tools = await loadIndex();
    handleStatusMock.mockRejectedValue(new Error("boom"));

    const result = await tools.get("project_status")!.callback({});

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("boom");
  });

  it("logs success:true for a non-error handler result", async () => {
    const tools = await loadIndex();
    handleStatusMock.mockResolvedValue(OK_RESULT);

    await tools.get("project_status")!.callback({});

    expect(appendMetricsLogMock).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ tool: "project_status", success: true })
    );
  });

  it("logs success:false for an isError handler result, without throwing", async () => {
    const tools = await loadIndex();
    handleStatusMock.mockResolvedValue({ content: [{ type: "text", text: "nope" }], isError: true });

    await tools.get("project_status")!.callback({});

    expect(appendMetricsLogMock).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ tool: "project_status", success: false })
    );
  });

  it("scopes the metrics log path by project_name when present, and to _unscoped otherwise", async () => {
    const tools = await loadIndex();
    handleStatusMock.mockResolvedValue(OK_RESULT);
    handleGetNodeMock.mockResolvedValue(OK_RESULT);

    await tools.get("project_status")!.callback({});
    expect(appendMetricsLogMock).toHaveBeenLastCalledWith(expect.stringContaining("_unscoped"), expect.anything());

    await tools.get("get_node")!.callback({ project_name: "proj", node_id: "n1" });
    expect(appendMetricsLogMock).toHaveBeenLastCalledWith(expect.stringContaining("proj"), expect.anything());
  });

  // Spec 065 — withMetrics derives a few extra fields for `nodum metrics` to
  // report on: the query text, whether a token budget was supplied, and
  // (text-scraped from buildSmartContext's own formatted footer, since
  // there's no structured return value for these) cache-hit/truncated
  // status and the reported relevant-node count.
  it("logs the query and budgetApplied when search_graph is called with a token_budget", async () => {
    const tools = await loadIndex();
    handleSearchMock.mockResolvedValue(OK_RESULT);

    await tools.get("search_graph")!.callback({ project_name: "proj", query: "auth flow", token_budget: 500 });

    expect(appendMetricsLogMock).toHaveBeenLastCalledWith(
      expect.any(String),
      expect.objectContaining({ query: "auth flow", budgetApplied: true })
    );
  });

  // Spec 070: `token_budget` now defaults (see DEFAULT_SEARCH_TOKEN_BUDGET
  // in index.ts) instead of being purely opt-in, so the common no-arg path
  // now exercises budgeting and `budgetApplied` reflects that — this
  // replaces the pre-070 expectation (a caller who didn't pass
  // `token_budget` got `budgetApplied: undefined`).
  it("sets budgetApplied (and passes the default budget to handleSearch) when no token_budget is supplied", async () => {
    const tools = await loadIndex();
    handleSearchMock.mockResolvedValue(OK_RESULT);

    await tools.get("search_graph")!.callback({ project_name: "proj", query: "auth flow" });

    expect(handleSearchMock).toHaveBeenLastCalledWith("proj", "auth flow", undefined, 1500);
    const lastCall = appendMetricsLogMock.mock.calls[appendMetricsLogMock.mock.calls.length - 1];
    expect(lastCall[1].budgetApplied).toBe(true);
  });

  it("treats explicit token_budget: 0 as unbounded — passes undefined to handleSearch and does not set budgetApplied", async () => {
    const tools = await loadIndex();
    handleSearchMock.mockResolvedValue(OK_RESULT);

    await tools.get("search_graph")!.callback({ project_name: "proj", query: "auth flow", token_budget: 0 });

    expect(handleSearchMock).toHaveBeenLastCalledWith("proj", "auth flow", undefined, undefined);
    const lastCall = appendMetricsLogMock.mock.calls[appendMetricsLogMock.mock.calls.length - 1];
    expect(lastCall[1].budgetApplied).toBeUndefined();
  });

  it("treats explicit token_budget: null as unbounded — passes undefined to handleSearch and does not set budgetApplied", async () => {
    const tools = await loadIndex();
    handleSearchMock.mockResolvedValue(OK_RESULT);

    await tools.get("search_graph")!.callback({ project_name: "proj", query: "auth flow", token_budget: null });

    expect(handleSearchMock).toHaveBeenLastCalledWith("proj", "auth flow", undefined, undefined);
    const lastCall = appendMetricsLogMock.mock.calls[appendMetricsLogMock.mock.calls.length - 1];
    expect(lastCall[1].budgetApplied).toBeUndefined();
  });

  it("passes an explicit non-zero token_budget through unchanged", async () => {
    const tools = await loadIndex();
    handleSearchMock.mockResolvedValue(OK_RESULT);

    await tools.get("search_graph")!.callback({ project_name: "proj", query: "auth flow", token_budget: 500 });

    expect(handleSearchMock).toHaveBeenLastCalledWith("proj", "auth flow", undefined, 500);
  });

  it("derives cacheHit and resultNodeCount from the response text's own footer", async () => {
    const tools = await loadIndex();
    handleSearchMock.mockResolvedValue({
      content: [{ type: "text", text: "Found 5 relevant nodes (📦 from cache)\n...\n• Context includes: 5 relevant nodes\n  (served from cache)" }],
    });

    await tools.get("search_graph")!.callback({ project_name: "proj", query: "auth" });

    expect(appendMetricsLogMock).toHaveBeenLastCalledWith(
      expect.any(String),
      expect.objectContaining({ cacheHit: true, resultNodeCount: 5 })
    );
  });

  it("derives truncated from the response text's own footer", async () => {
    const tools = await loadIndex();
    handleSearchMock.mockResolvedValue({
      content: [{ type: "text", text: "...\n• Context includes: 3 relevant nodes (of 20 found — cut short by token budget)\n  (truncated to fit token budget)" }],
    });

    await tools.get("search_graph")!.callback({ project_name: "proj", query: "auth", token_budget: 100 });

    expect(appendMetricsLogMock).toHaveBeenLastCalledWith(
      expect.any(String),
      expect.objectContaining({ truncated: true })
    );
  });

  it("does not set cacheHit, truncated, query, or resultNodeCount for a tool with none of those concepts", async () => {
    const tools = await loadIndex();
    handleStatusMock.mockResolvedValue(OK_RESULT);

    await tools.get("project_status")!.callback({});

    const lastCall = appendMetricsLogMock.mock.calls[appendMetricsLogMock.mock.calls.length - 1];
    expect(lastCall[1].cacheHit).toBeUndefined();
    expect(lastCall[1].truncated).toBeUndefined();
    expect(lastCall[1].query).toBeUndefined();
    expect(lastCall[1].resultNodeCount).toBeUndefined();
  });

  it("connects a real transport via server.connect() on load", async () => {
    await loadIndex();
    expect(connectMock).toHaveBeenCalledTimes(1);
  });
});
