import type { ParseResult, FileInfo, Node, Edge, NodeType } from '../types.js';
import { getNodeGroup, normalizeNodeId } from '../types.js';
import { buildDuplicateSignals } from './duplicate-hash.js';
import { resolveDartImport } from './import-resolver.js';
import { findDartPackages, type DartPackage } from './pubspec.js';
import { TreeSitterParser } from './treesitter/base.js';
import type { TSNode } from './treesitter/engine.js';
import { computeCognitiveComplexity, type CognitiveConfig } from './cognitive-complexity.js';

// Every node shape in this file was verified against the shipped
// tree-sitter-dart.wasm (spec 080), not taken from generic grammar docs.

// `boundary` is empty because Dart's only nestable named callable, a local
// function, isn't extracted as its own node — its branches count toward the
// enclosing function, as closures' do.
const DART_COGNITIVE_CONFIG: CognitiveConfig = {
  nesting: new Set(['if_statement', 'if_element', 'for_statement', 'for_element', 'while_statement', 'do_statement', 'catch_clause']),
  nestingOnly: new Set(['function_expression', 'lambda_expression']),
  boundary: new Set(),
  isBooleanOp: node => node.type === 'logical_and_expression' || node.type === 'logical_or_expression',
  calleeName: bareCalleeName,
};

// `if_element`/`for_element` are Dart's collection-`if`/`for`, which is how
// Flutter `build()` methods commonly branch. Boolean operators are counted
// by operator token, one per `&&`/`||`. `switch_statement_default` is
// excluded, matching every other parser's default-branch posture.
const COMPLEXITY_NODE_TYPES = new Set([
  'if_statement',
  'if_element',
  'for_statement',
  'for_element',
  'while_statement',
  'do_statement',
  'catch_clause',
  'switch_statement_case',
  'switch_expression_case',
  'conditional_expression',
  'if_null_expression',
  'logical_and_operator',
  'logical_or_operator',
]);

const LITERAL_NODE_TYPES = new Set([
  'decimal_integer_literal',
  'hex_integer_literal',
  'decimal_floating_point_literal',
  'string_literal',
  'symbol_literal',
  'null_literal',
  'true',
  'false',
]);

// A mixin has no NodeType of its own: like a Swift `actor`, it's a named
// type with members, and `class` is the closest existing semantic. Same for
// an extension type, which (unlike an `extension`) declares a new type.
const TYPE_KINDS: Record<string, NodeType> = {
  class_definition: 'class',
  mixin_declaration: 'class',
  extension_type_declaration: 'class',
  enum_declaration: 'enum',
  extension_declaration: 'extension',
};

interface CallableUnit {
  nodeId: string;
  name: string;
  body: TSNode;
}

interface Signature {
  /** Dart's own spelling: `load`, `Home.named`, `count=` for a setter, `operator ==`. */
  name: string;
  isConstructor: boolean;
}

export class DartParser extends TreeSitterParser {
  language = 'Dart';
  extensions = ['.dart'];
  // No `ignoredDirs`: `.dart_tool` is covered by file discovery's hidden-
  // directory rule, and `build` by its cross-cutting set.
  protected grammarFile = 'tree-sitter-dart.wasm';

  loadImportContext(projectPath: string, knownFilesByPath: Map<string, string>): Promise<DartPackage[]> {
    return findDartPackages(projectPath, [...knownFilesByPath.keys()].filter(p => p.toLowerCase().endsWith('.dart')));
  }

  resolveImport(
    specifier: string,
    importingFilePath: string,
    _knownFileIds: Set<string>,
    knownFilesByPath: Map<string, string>,
    context?: unknown,
  ): string[] {
    return resolveDartImport(specifier, importingFilePath, knownFilesByPath, (context as DartPackage[] | undefined) ?? []);
  }

  async parse(file: FileInfo): Promise<ParseResult> {
    const { parser } = await this.ensureReady();
    const tree = parser.parse(file.content);
    const root = tree!.rootNode;

    const nodes: Node[] = [];
    const edges: Edge[] = [];
    const callables: CallableUnit[] = [];
    const group = getNodeGroup(file.path);

    const fileId = normalizeNodeId(file.path, file.path, 'file');
    nodes.push({ id: fileId, label: file.path.split('/').pop() || file.path, type: 'file', file: file.path, group });

    // First declaration wins on an id collision, as in every parser here.
    const seenIds = new Set<string>([fileId]);
    const addNode = (id: string, label: string, type: NodeType, ownerId: string, defNode: TSNode, body: TSNode | null): void => {
      if (seenIds.has(id)) return;
      seenIds.add(id);
      nodes.push({
        id,
        label,
        type,
        file: file.path,
        group,
        line: defNode.startPosition.row + 1,
        ...(body
          ? {
              complexity: computeComplexity(body),
              cognitiveComplexity: computeCognitiveComplexity(body, DART_COGNITIVE_CONFIG, label),
              ...buildDuplicateSignals(collectNormalizedTokens(body)),
            }
          : {}),
      });
      edges.push({ source: ownerId, target: id, relation: 'defines' });
      if (body) callables.push({ nodeId: id, name: label, body });
    };

    // Dart only allows type declarations at the top level, so iterating the
    // root's own children sees all of them.
    for (const child of root.namedChildren) {
      if (!child) continue;

      const kind = TYPE_KINDS[child.type];
      if (!kind) {
        const signature = readSignature(child);
        if (!signature) continue;
        addNode(
          normalizeNodeId(file.path, idSafeName(signature.name), 'function'),
          signature.name, 'function', fileId, child, functionBodyAfter(child),
        );
        continue;
      }

      const isExtension = kind === 'extension';
      const typeName = declaredTypeName(child);
      if (!typeName) continue;
      // An unnamed `extension on String` is labelled by its target, and
      // every extension's id is suffixed so it can't collide with a type of
      // the same name (same scheme as swift.ts).
      const idName = isExtension ? `${idSafeName(typeName)}+ext` : idSafeName(typeName);
      const typeId = normalizeNodeId(file.path, idName, kind);
      addNode(typeId, isExtension ? `${typeName} (extension)` : typeName, kind, fileId, child, null);

      // A mixin's body carries no field name, unlike every other kind's.
      const body = child.childForFieldName('body') ?? child.namedChildren.find(c => c?.type === 'class_body');
      for (const member of body?.namedChildren ?? []) {
        // `method_signature` has a body following it; `declaration` is the
        // bodiless form (abstract/external members, but also fields).
        if (member?.type !== 'method_signature' && member?.type !== 'declaration') continue;
        const signatureNode = member.namedChildren.find(c => c && readSignature(c));
        const signature = signatureNode && readSignature(signatureNode);
        if (!signature) continue;

        const memberBody = functionBodyAfter(member);
        // `const Home({super.key});` only forwards fields. Nearly every
        // widget has one, so a node for each would be pure noise.
        if (signature.isConstructor && !memberBody) continue;

        addNode(
          normalizeNodeId(file.path, `${idName}#${idSafeName(signature.name)}`, 'method'),
          signature.name, 'method', typeId, member, memberBody,
        );
      }
    }

    extractCalls(callables, edges);
    const imports = extractImports(root);

    tree!.delete();
    parser.delete();

    return { nodes, edges, imports };
  }
}

function declaredTypeName(node: TSNode): string | undefined {
  return (
    node.childForFieldName('name') ??
    // A mixin's name is a plain child, not a field.
    node.namedChildren.find(c => c?.type === 'identifier') ??
    // An unnamed extension: fall back to the type it extends.
    node.childForFieldName('class')
  )?.text;
}

/** Reads a signature node's name, or null if `node` isn't a function/method/accessor/constructor signature. */
function readSignature(node: TSNode): Signature | null {
  switch (node.type) {
    case 'function_signature':
    case 'getter_signature': {
      const name = node.childForFieldName('name')?.text;
      return name ? { name, isConstructor: false } : null;
    }
    case 'setter_signature': {
      const name = node.childForFieldName('name')?.text;
      // Dart's own name for a setter — keeps it distinct from its getter.
      return name ? { name: `${name}=`, isConstructor: false } : null;
    }
    case 'operator_signature': {
      const params = node.namedChildren.find(c => c?.type === 'formal_parameter_list');
      const operator = node.text.slice(0, params ? params.startIndex - node.startIndex : undefined).split('operator').pop()?.trim();
      return operator ? { name: `operator ${operator}`, isConstructor: false } : null;
    }
    case 'constructor_signature':
    case 'constant_constructor_signature':
    case 'factory_constructor_signature':
    case 'redirecting_factory_constructor_signature': {
      const parts = node.namedChildren.filter(c => c?.type === 'identifier').map(c => c!.text);
      return parts.length ? { name: parts.join('.'), isConstructor: true } : null;
    }
    default:
      return null;
  }
}

/** A signature's body is its next sibling in this grammar, not its child. */
function functionBodyAfter(node: TSNode): TSNode | null {
  const next = node.nextNamedSibling;
  return next?.type === 'function_body' ? next : null;
}

/**
 * `normalizeNodeId` collapses punctuation and repeated underscores, which
 * would merge names Dart keeps apart: `_load` (private) with `load`, the
 * setter `count=` with the getter `count`, `_Foo` with the `_$Foo` that code
 * generators emit beside it, and every operator with every other. Spelling the distinguishing part out keeps their ids unique.
 */
function idSafeName(name: string): string {
  if (name.startsWith('operator ')) {
    return `operator_${[...name.slice('operator '.length)].map(c => c.charCodeAt(0)).join('_')}`;
  }
  const underscores = name.match(/^_*/)![0].length;
  const spelled = name.slice(underscores).replace(/=$/, '_setter').replace(/\$/g, '_dollar_');
  return underscores ? `private${underscores}_${spelled}` : spelled;
}

/**
 * The callee of a bare call: an identifier directly followed by its
 * arguments. This grammar has no call node — `foo(1)` is an `identifier`
 * and a sibling `selector` — so `x.foo()`/`this.foo()` naturally don't
 * match, the same unresolved-receiver posture as every other parser here.
 */
function bareCalleeName(node: TSNode): string | null {
  if (node.type !== 'identifier') return null;
  const next = node.nextNamedSibling;
  return next?.type === 'selector' && next.namedChild(0)?.type === 'argument_part' ? node.text : null;
}

/** Same-file `calls` edges (spec 034). Local functions and closures roll up into the enclosing callable. */
function extractCalls(callables: CallableUnit[], edges: Edge[]): void {
  const nameToNodeId = new Map<string, string>();
  for (const { name, nodeId } of callables) {
    if (!nameToNodeId.has(name)) nameToNodeId.set(name, nodeId);
  }

  for (const { nodeId, body } of callables) {
    const calledIds = new Set<string>();
    for (const identifier of body.descendantsOfType('identifier')) {
      const callee = identifier && bareCalleeName(identifier);
      const targetId = callee && nameToNodeId.get(callee);
      if (targetId) calledIds.add(targetId);
    }
    for (const targetId of calledIds) {
      edges.push({ source: nodeId, target: targetId, relation: 'calls' });
    }
  }
}

/**
 * Every URI this file pulls in: imports, exports (a barrel file really does
 * depend on what it re-exports), conditional-import alternatives, and
 * `part`s. `part of` is skipped: it points back at the owning library, so
 * it would turn every `part` into a two-file cycle.
 */
function extractImports(root: TSNode): string[] {
  const imports = new Set<string>();
  for (const directive of root.namedChildren) {
    if (directive?.type !== 'import_or_export' && directive?.type !== 'part_directive') continue;
    for (const uri of directive.descendantsOfType('uri')) {
      const specifier = uri?.text.replace(/^r?(['"]{3}|['"])|(['"]{3}|['"])$/g, '');
      if (specifier) imports.add(specifier);
    }
  }
  return [...imports];
}

/** McCabe cyclomatic complexity. */
function computeComplexity(bodyNode: TSNode): number {
  return 1 + bodyNode.descendantsOfType([...COMPLEXITY_NODE_TYPES]).length;
}

/** Normalized structural token stream for duplication detection — same ID/LIT/node-type scheme as every other parser here. */
function collectNormalizedTokens(bodyNode: TSNode): string[] {
  const tokens: string[] = [];

  function visit(node: TSNode | null): void {
    if (!node) return;
    if (node.type === 'identifier' || node.type === 'type_identifier') {
      tokens.push('ID');
    } else if (LITERAL_NODE_TYPES.has(node.type)) {
      tokens.push('LIT');
    } else {
      tokens.push(node.type);
      for (const child of node.namedChildren) visit(child);
    }
  }

  for (const child of bodyNode.namedChildren) visit(child);
  return tokens;
}

export default new DartParser();
