/**
 * Every tool `packages/mcp` registers. `nodum metrics --share` lets only
 * these names through from the metrics log, so nothing unexpected in a log
 * entry can reach a report someone posts publicly (spec 084). A test in
 * `packages/mcp` fails if this list and the registered tools differ.
 */
export const MCP_TOOL_NAMES = [
  'sync_project',
  'project_status',
  'get_graph',
  'get_node',
  'search_graph',
  'get_dependencies',
  'get_dependents',
  'analyze_file',
  'expand_cluster',
  'trace_impact',
  'find_bottlenecks',
  'explain_architecture',
  'find_similar_code',
  'suggest_refactoring',
  'add_note',
  'get_notes',
] as const;
