// Helpers shared by the rules.

// The linted file's path, on the current and the older rule-context API alike.
export function getFilename(context) {
  return context.filename ?? context.getFilename?.() ?? ''
}

// A node's [start, end] in the source.
function rangeOf(node) {
  return node.range ?? [node.start, node.end]
}

/** Test files, which build fixtures freely and are exempt from most rules. */
export const TEST_FILE = /\.test\.tsx?$/

/** The whole source text of the linted file. */
export function sourceText(context) {
  return context.sourceCode?.text ?? context.getSourceCode?.().text ?? ''
}

// A `// oxlint-disable-next-line ...` comment on the line(s) right above a node.
const DISABLE_DIRECTIVES = /(?:\n[ \t]*\/\/[ \t]*oxlint-disable-next-line\b[^\n]*)+$/u

/**
 * The TSDoc block (`/** … *\/`) written directly above a node, or null. An `oxlint-disable-next-line`
 * comment between the two has to sit right above the node, so it does not separate them.
 */
export function leadingTsdoc(context, node) {
  const text = sourceText(context)
  const [start] = rangeOf(node)
  const before = text.slice(0, start).trimEnd().replace(DISABLE_DIRECTIVES, '').trimEnd()
  if (!before.endsWith('*/')) return null
  const open = before.lastIndexOf('/**')
  if (open === -1) return null
  // A block comment that opens with `/*` but not `/**` is not TSDoc.
  const close = before.indexOf('*/', open)
  return close === before.length - 2 ? before.slice(open) : null
}

function isFunctionInit(declarator) {
  const init = declarator.init
  return init?.type === 'ArrowFunctionExpression' || init?.type === 'FunctionExpression'
}

/**
 * The functions and classes an export statement declares: a function declaration, a class, or a
 * const holding a function. Each comes with the node its TSDoc sits above (the export).
 */
export function exportedDeclarations(node) {
  const declaration = node.declaration
  if (declaration?.type === 'FunctionDeclaration' && declaration.id) {
    return [{ name: declaration.id.name, kind: 'function', node }]
  }
  if (declaration?.type === 'ClassDeclaration' && declaration.id) {
    return [{ name: declaration.id.name, kind: 'class', node }]
  }
  if (declaration?.type === 'VariableDeclaration') {
    return declaration.declarations
      .filter((d) => d.id.type === 'Identifier' && isFunctionInit(d))
      .map((d) => ({ name: d.id.name, kind: 'function', node }))
  }
  return []
}
