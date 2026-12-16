import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mkdtemp, mkdir, writeFile, rm } from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";
import { buildShareReport, shareMetricsCommand, SHARE_NOTICE, type ShareInput } from "./metrics-share.js";
import type { ToolCallMetric } from "@caiquebrito/nodum-core";

const SECRET = "SECRET_MARKER";

function metric(overrides: Partial<ToolCallMetric> = {}): ToolCallMetric {
  return { timestamp: "2026-08-01T10:00:00.000Z", tool: "search_graph", durationMs: 10, approxTokens: 100, success: true, ...overrides };
}

function report(overrides: Partial<ShareInput> = {}) {
  return buildShareReport({
    metrics: [metric()], projectCount: 1, largestProjectFiles: 50,
    nodumVersion: "2.18.0", nodeVersion: "v22.3.1", platform: "darwin", ...overrides,
  });
}

describe("buildShareReport", () => {
  it("contains exactly the documented fields", () => {
    expect(report({ metrics: [metric(), metric({ tool: "get_node", approxTokens: undefined })] })).toEqual({
      reportVersion: 1, nodumVersion: "2.18.0", node: 22, platform: "darwin", activeDays: 1, projects: "1", projectFiles: "<100",
      tools: [
        { tool: "search_graph", calls: 1, successRate: 100, p50Ms: 10, p95Ms: 10, meanTokens: 100, cacheHitRate: 0, truncationRate: 0 },
        { tool: "get_node", calls: 1, successRate: 100, p50Ms: 10, p95Ms: 10 },
      ],
    });
  });

  it("drops entries whose numeric fields are not numbers", () => {
    const bad = [metric({ durationMs: SECRET as never }), metric({ approxTokens: SECRET as never }), null as never];
    expect(report({ metrics: [...bad, metric()] }).tools[0].calls).toBe(1);
  });

  it("counts distinct days and ignores an unreadable timestamp", () => {
    const timestamps = ["2026-08-01T01:00:00Z", "2026-08-01T23:00:00Z", "2026-08-03T01:00:00Z", "nonsense"];
    expect(report({ metrics: timestamps.map(timestamp => metric({ timestamp })) }).activeDays).toBe(2);
  });

  it("rounds numbers and reports sizes as ranges", () => {
    const r = report({ metrics: [metric({ durationMs: 1234, approxTokens: 5678 })] });
    expect(r.tools[0]).toMatchObject({ p50Ms: 1200, meanTokens: 5700 });
    expect([0, 1, 2, 5, 6].map(projectCount => report({ projectCount }).projects)).toEqual(["0", "1", "2-5", "2-5", "6+"]);
    expect([99, 100, 999, 1000, 9999, 10000].map(largestProjectFiles => report({ largestProjectFiles }).projectFiles)).toEqual([
      "<100", "100-999", "100-999", "1000-9999", "1000-9999", "10000+",
    ]);
    expect(report({ platform: "freebsd" }).platform).toBe("other");
  });
});

describe("shareMetricsCommand", () => {
  let dir: string;
  let stdout: string;
  let stderr: string;

  async function log(project: string, lines: string) {
    await mkdir(join(dir, project, "logs"), { recursive: true });
    await writeFile(join(dir, project, "logs", "metrics.jsonl"), lines);
  }

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "nodum-share-"));
    stdout = stderr = "";
    vi.spyOn(console, "log").mockImplementation(s => void (stdout += s));
    vi.spyOn(console, "error").mockImplementation(s => void (stderr += s));
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await rm(dir, { recursive: true, force: true });
  });

  it("sums all projects, leaks no free text, and makes no request", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const project = `${SECRET}-project`;
    const line = JSON.stringify({ ...metric({ query: SECRET, projectName: SECRET }), extra: SECRET });
    await log(project, `${line}\n${JSON.stringify(metric({ tool: SECRET }))}\n{"torn`);
    await log("_unscoped", `${JSON.stringify(metric({ tool: "project_status" }))}\n`);
    await log("never-synced", `${JSON.stringify(metric())}\n`);
    await writeFile(join(dir, "projects.json"), JSON.stringify({ [project]: { name: project, path: SECRET, stats: { files: 250 } } }));

    await shareMetricsCommand(dir, "2.18.0");

    const parsed = JSON.parse(stdout);
    expect(parsed).toMatchObject({ projects: "1", projectFiles: "100-999" });
    expect(Object.fromEntries(parsed.tools.map((t: { tool: string; calls: number }) => [t.tool, t.calls]))).toEqual({
      search_graph: 2, project_status: 1, other: 1,
    });
    expect(stdout + stderr).not.toContain(SECRET);
    expect(stdout).not.toContain("2026-08");
    expect(stderr).toBe(SHARE_NOTICE);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("prints no report when there is nothing logged, even with no data directory", async () => {
    await shareMetricsCommand(dir, "2.18.0");
    await shareMetricsCommand(join(dir, "missing"), "2.18.0");
    await log("empty", "");
    await shareMetricsCommand(dir, "2.18.0");
    expect(stdout).toBe("");
    expect(stderr).toContain("nothing to share");
  });

  it("rejects a project path or --json instead of ignoring them", async () => {
    await expect(shareMetricsCommand(dir, "2.18.0", { projectPath: "." })).rejects.toThrow(/all projects/);
    await expect(shareMetricsCommand(dir, "2.18.0", { json: true })).rejects.toThrow(/--json/);
  });
});
