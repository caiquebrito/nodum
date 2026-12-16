#!/usr/bin/env node

import { ensureLiftoffOnly } from '@caiquebrito/nodum-core';
ensureLiftoffOnly();

import { Command } from 'commander';
import { homedir } from 'os';
import type { ProjectIndexEntry } from '@caiquebrito/nodum-core';
import { syncProject } from '../commands/sync.js';
import { getOwnVersion, printUpdateNoticeIfAny } from '../utils/update-notice.js';

const program = new Command();

function getNodeumDataDir(): string {
  const env = process.env.NODUM_DATA_DIR;
  if (env) return env;
  return `${homedir()}/.nodum`;
}

program
  .name('nodum')
  .description('Local knowledge graph for your code — scan projects, build interactive 3D graphs')
  .version(getOwnVersion());

program
  .command('init [projectPath]')
  .description('Interactive setup: sync + Claude Code integration')
  .action(async (projectPath: string | undefined) => {
    try {
      const nodumDataDir = getNodeumDataDir();
      const { initProject } = await import('../commands/init.js');
      await initProject(projectPath || process.cwd(), nodumDataDir);
      await printUpdateNoticeIfAny(nodumDataDir);
    } catch (error) {
      console.error('❌ Error:', error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  });

program
  .command('sync [projectPath]')
  .description('Scan and index a project, generate knowledge graph (defaults to current directory)')
  .option('--incremental', 'Only re-parse files changed since the last sync (falls back to a full sync if none exists)')
  .action(async (projectPath: string | undefined, options: { incremental?: boolean }) => {
    try {
      const nodumDataDir = getNodeumDataDir();
      const pathToSync = projectPath || process.cwd();
      await syncProject(pathToSync, nodumDataDir, { incremental: options.incremental });
      await printUpdateNoticeIfAny(nodumDataDir);
    } catch (error) {
      console.error('❌ Error:', error instanceof Error ? error.message : String(error));
      // Prints the real underlying stack (sync.ts appends the original
      // error's stack onto its own, including anything attached via
      // `.cause`) — sync failures are exactly the class of bug where the
      // stack trace is the only way to find which recursive call actually
      // overflowed on a real, large project; a bare message alone isn't
      // enough to investigate one.
      if (error instanceof Error && error.stack) {
        console.error(error.stack);
      }
      process.exit(1);
    }
  });

program
  .command('config [projectPath]')
  .description('Show or update scan configuration (include/exclude patterns)')
  .option('--set-include <patterns>', 'Comma-separated patterns — only matching files are scanned')
  .option('--set-exclude <patterns>', 'Comma-separated patterns to exclude, in addition to .gitignore')
  .option('--set-architecture-rules <rules>', 'Comma-separated from:to group pairs to disallow importing (e.g. "ui:repo,model:service")')
  .action(async (
    projectPath: string | undefined,
    options: { setInclude?: string; setExclude?: string; setArchitectureRules?: string },
  ) => {
    try {
      const { showOrUpdateConfig } = await import('../commands/config.js');
      await showOrUpdateConfig(projectPath || process.cwd(), options);
    } catch (error) {
      console.error('❌ Error:', error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  });

program
  .command('architecture [projectPath]')
  .description('Detect imports that violate declared architecture rules')
  .option('--json', 'Output machine-readable JSON instead of a formatted summary')
  .option('--rule <rules>', 'Comma-separated from:to group pairs to disallow, in addition to any persisted in .nodumrc.json')
  .action(async (projectPath: string | undefined, options: { json?: boolean; rule?: string }) => {
    try {
      const nodumDataDir = getNodeumDataDir();
      const { architectureCommand } = await import('../commands/architecture.js');
      await architectureCommand(projectPath || process.cwd(), nodumDataDir, options);
    } catch (error) {
      console.error('❌ Error:', error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  });

program
  .command('watch [projectPath]')
  .description('Watch a project and automatically sync on file changes (incremental)')
  .option('--debounce <ms>', 'Milliseconds to wait after a change before syncing', '500')
  .action(async (projectPath: string | undefined, options: { debounce: string }) => {
    try {
      const nodumDataDir = getNodeumDataDir();
      const { watchProject } = await import('../commands/watch.js');
      await watchProject(projectPath || process.cwd(), nodumDataDir, {
        debounceMs: parseInt(options.debounce, 10),
      });
    } catch (error) {
      console.error('❌ Error:', error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  });

program
  .command('export [projectPath]')
  .description("Export a synced project's graph to JSON, GraphML, or CSV")
  .option('--format <format>', 'json | graphml | csv', 'json')
  .option('--output <path>', 'Output path (base path for csv, which writes two files)')
  .action(async (projectPath: string | undefined, options: { format: string; output?: string }) => {
    try {
      const nodumDataDir = getNodeumDataDir();
      const { exportGraph } = await import('../commands/export.js');
      await exportGraph(projectPath || process.cwd(), nodumDataDir, {
        format: options.format as 'json' | 'graphml' | 'csv',
        output: options.output,
      });
    } catch (error) {
      console.error('❌ Error:', error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  });

program
  .command('metrics [projectPath]')
  .description('Report MCP tool call telemetry recorded during real sessions (calls, latency, cache hits, truncation)')
  .option('--json', 'Output machine-readable JSON instead of a formatted summary')
  .option('--share', 'Print a summary of all projects that is safe to post publicly; nothing is sent')
  .action(async (projectPath: string | undefined, options: { json?: boolean; share?: boolean }) => {
    try {
      const nodumDataDir = getNodeumDataDir();
      if (options.share) {
        const { shareMetricsCommand } = await import('../commands/metrics-share.js');
        await shareMetricsCommand(nodumDataDir, getOwnVersion(), { projectPath, json: options.json });
        return;
      }
      const { metricsCommand } = await import('../commands/metrics.js');
      await metricsCommand(projectPath || process.cwd(), nodumDataDir, options);
    } catch (error) {
      console.error('❌ Error:', error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  });

program
  .command('note <message> [projectPath]')
  .description('Record a short, timestamped note in a local, cross-session decision log (spec 082)')
  .action(async (message: string, projectPath: string | undefined) => {
    try {
      const nodumDataDir = getNodeumDataDir();
      const { noteCommand } = await import('../commands/note.js');
      await noteCommand(message, projectPath || process.cwd(), nodumDataDir);
    } catch (error) {
      console.error('❌ Error:', error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  });

program
  .command('notes [projectPath]')
  .description('Show the most recent entries from the local decision log (spec 082)')
  .option('--limit <n>', 'Number of recent entries to show (default 10)', (v) => parseInt(v, 10))
  .option('--json', 'Output machine-readable JSON instead of a formatted summary')
  .action(async (projectPath: string | undefined, options: { limit?: number; json?: boolean }) => {
    try {
      const nodumDataDir = getNodeumDataDir();
      const { notesCommand } = await import('../commands/note.js');
      await notesCommand(projectPath || process.cwd(), nodumDataDir, options);
    } catch (error) {
      console.error('❌ Error:', error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  });

program
  .command('diff <a> <b>')
  .description('Compare two graph snapshots (file paths or synced project names)')
  .option('--json', 'Output machine-readable JSON instead of a formatted summary')
  .action(async (a: string, b: string, options: { json?: boolean }) => {
    try {
      const nodumDataDir = getNodeumDataDir();
      const { diffCommand } = await import('../commands/diff.js');
      await diffCommand(a, b, nodumDataDir, options);
    } catch (error) {
      console.error('❌ Error:', error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  });

program
  .command('cycles [projectPath]')
  .description('Detect circular imports in a synced project')
  .option('--json', 'Output machine-readable JSON instead of a formatted summary')
  .action(async (projectPath: string | undefined, options: { json?: boolean }) => {
    try {
      const nodumDataDir = getNodeumDataDir();
      const { cyclesCommand } = await import('../commands/cycles.js');
      await cyclesCommand(projectPath || process.cwd(), nodumDataDir, options);
    } catch (error) {
      console.error('❌ Error:', error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  });

program
  .command('dead-code [projectPath]')
  .description('Find files no other file imports — candidates for dead code')
  .option('--json', 'Output machine-readable JSON instead of a formatted summary')
  .option('--entry <patterns>', 'Comma-separated globs treated as entry points in addition to the built-in defaults')
  .action(async (projectPath: string | undefined, options: { json?: boolean; entry?: string }) => {
    try {
      const nodumDataDir = getNodeumDataDir();
      const { deadCodeCommand } = await import('../commands/dead-code.js');
      await deadCodeCommand(projectPath || process.cwd(), nodumDataDir, options);
    } catch (error) {
      console.error('❌ Error:', error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  });

program
  .command('complexity [projectPath]')
  .description('Rank functions/methods by cyclomatic complexity')
  .option('--json', 'Output machine-readable JSON instead of a formatted summary')
  .option('--threshold <n>', 'Only show functions with complexity >= n')
  .option('--cognitive', 'Rank by cognitive complexity instead — nesting-depth-aware, rewards flat code over deeply nested code (spec 045)')
  .action(async (projectPath: string | undefined, options: { json?: boolean; threshold?: string; cognitive?: boolean }) => {
    try {
      const nodumDataDir = getNodeumDataDir();
      const { complexityCommand } = await import('../commands/complexity.js');
      await complexityCommand(projectPath || process.cwd(), nodumDataDir, {
        json: options.json,
        threshold: options.threshold ? parseInt(options.threshold, 10) : undefined,
        cognitive: options.cognitive,
      });
    } catch (error) {
      console.error('❌ Error:', error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  });

program
  .command('duplicates [projectPath]')
  .description('Find structurally near-identical functions/methods')
  .option('--json', 'Output machine-readable JSON instead of a formatted summary')
  .option('--fuzzy', 'Group near-duplicates (MinHash-estimated fuzzy similarity) instead of exact matches, transitively closed across the whole project (spec 052)')
  .option('--threshold <n>', 'Fuzzy mode only: minimum pairwise similarity, 0-1 (default 0.65)')
  .option('--limit <n>', 'Fuzzy mode only: cap the number of groups returned (default 20)')
  .action(async (projectPath: string | undefined, options: { json?: boolean; fuzzy?: boolean; threshold?: string; limit?: string }) => {
    try {
      const nodumDataDir = getNodeumDataDir();
      const { duplicatesCommand } = await import('../commands/duplicates.js');
      await duplicatesCommand(projectPath || process.cwd(), nodumDataDir, {
        json: options.json,
        fuzzy: options.fuzzy,
        threshold: options.threshold ? parseFloat(options.threshold) : undefined,
        limit: options.limit ? parseInt(options.limit, 10) : undefined,
      });
    } catch (error) {
      console.error('❌ Error:', error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  });

program
  .command('trace-impact <projectPath> <node>')
  .description('Show every file transitively affected by changing a given node (file path, name, or node ID)')
  .option('--json', 'Output machine-readable JSON instead of a formatted summary')
  .option('--max-depth <n>', 'Cap how many hops to report')
  .action(async (projectPath: string, nodeId: string, options: { json?: boolean; maxDepth?: string }) => {
    try {
      const nodumDataDir = getNodeumDataDir();
      const { traceImpactCommand } = await import('../commands/trace-impact.js');
      await traceImpactCommand(projectPath, nodeId, nodumDataDir, {
        json: options.json,
        maxDepth: options.maxDepth ? parseInt(options.maxDepth, 10) : undefined,
      });
    } catch (error) {
      console.error('❌ Error:', error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  });

program
  .command('bottlenecks [projectPath]')
  .description('Rank files by a composite bottleneck score (complexity x dependents)')
  .option('--json', 'Output machine-readable JSON instead of a formatted summary')
  .option('--limit <n>', 'Cap the number of results')
  .action(async (projectPath: string | undefined, options: { json?: boolean; limit?: string }) => {
    try {
      const nodumDataDir = getNodeumDataDir();
      const { bottlenecksCommand } = await import('../commands/bottlenecks.js');
      await bottlenecksCommand(projectPath || process.cwd(), nodumDataDir, {
        json: options.json,
        limit: options.limit ? parseInt(options.limit, 10) : undefined,
      });
    } catch (error) {
      console.error('❌ Error:', error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  });

program
  .command('explain-architecture [projectPath]')
  .description('Auto-generate an architecture overview: layers, dependencies between them, and any rule violations')
  .option('--json', 'Output machine-readable JSON instead of a formatted summary')
  .action(async (projectPath: string | undefined, options: { json?: boolean }) => {
    try {
      const nodumDataDir = getNodeumDataDir();
      const { explainArchitectureCommand } = await import('../commands/explain-architecture.js');
      await explainArchitectureCommand(projectPath || process.cwd(), nodumDataDir, options);
    } catch (error) {
      console.error('❌ Error:', error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  });

program
  .command('similar-code <projectPath> <node>')
  .description('Find other functions/methods structurally near-identical to a given one, by name or node ID (exact or fuzzy match, spec 048)')
  .option('--json', 'Output machine-readable JSON instead of a formatted summary')
  .option('--threshold <n>', 'Minimum fuzzy-match similarity (0-1, default 0.8) — exact matches always included')
  .option('--limit <n>', 'Maximum number of matches to return (default 20)')
  .action(async (projectPath: string, nodeId: string, options: { json?: boolean; threshold?: string; limit?: string }) => {
    try {
      const nodumDataDir = getNodeumDataDir();
      const { similarCodeCommand } = await import('../commands/similar-code.js');
      await similarCodeCommand(projectPath, nodeId, nodumDataDir, {
        json: options.json,
        threshold: options.threshold ? parseFloat(options.threshold) : undefined,
        limit: options.limit ? parseInt(options.limit, 10) : undefined,
      });
    } catch (error) {
      console.error('❌ Error:', error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  });

program
  .command('suggest-refactoring [projectPath]')
  .description('Unified refactoring suggestions: cycles, dead code, architecture violations, high complexity, duplication')
  .option('--json', 'Output machine-readable JSON instead of a formatted summary')
  .option('--complexity-threshold <n>', 'Override the default complexity threshold (10)')
  .action(async (projectPath: string | undefined, options: { json?: boolean; complexityThreshold?: string }) => {
    try {
      const nodumDataDir = getNodeumDataDir();
      const { suggestRefactoringCommand } = await import('../commands/suggest-refactoring.js');
      await suggestRefactoringCommand(projectPath || process.cwd(), nodumDataDir, {
        json: options.json,
        complexityThreshold: options.complexityThreshold ? parseInt(options.complexityThreshold, 10) : undefined,
      });
    } catch (error) {
      console.error('❌ Error:', error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  });

program
  .command('status')
  .description('Show all synced projects')
  .action(async () => {
    try {
      const nodumDataDir = getNodeumDataDir();
      const fs = await import('fs/promises');

      try {
        const content = await fs.readFile(`${nodumDataDir}/projects.json`, 'utf-8');
        const projects: Record<string, ProjectIndexEntry> = JSON.parse(content);
        const projectList = Object.values(projects);

        if (projectList.length === 0) {
          console.log('No projects synced yet. Run: nodum sync (or nodum sync /path/to/project)');
          return;
        }

        console.log('\n📊 Synced Projects:\n');
        for (const project of projectList) {
          console.log(`  📦 ${project.name}`);
          console.log(`     Files: ${project.stats.files} | Functions: ${project.stats.functions} | Classes: ${project.stats.classes}`);
          console.log(`     Stack: ${project.stack.languages.join(', ') || 'unknown'}\n`);
        }
      } catch {
        console.log('No projects synced yet. Run: nodum sync (or nodum sync /path/to/project)');
      }
    } catch (error) {
      console.error('❌ Error:', error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  });

program
  .command('serve')
  .description(
    'Start 3D visualizer server on localhost:7842 (override with NODUM_PORT/NODUM_HOST — the server has no authentication, so only bind beyond localhost if you understand the exposure)',
  )
  .action(async () => {
    try {
      const nodumDataDir = getNodeumDataDir();
      const { startServer } = await import('../commands/serve.js');
      await startServer(nodumDataDir);
    } catch (error) {
      console.error('❌ Error:', error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  });

program.parse(process.argv);
