// Djangoer Studio's own lint rules (an oxlint JS plugin; rules are written as ESLint rules are).
// Ported from the `custom` plugins of drizzler and hakodate-developer-conference, keeping the
// rules that fit a React client. These look at what a config glob cannot: the code itself.
//
// 1. Name modules for what they do
//   no-utils-module         no module may be named `utils`
// 2. Do not modify values (build new ones instead)
//   no-let                  no `let`; compute a value once with `const`
//   no-array-mutation       no in-place array methods (push / sort / splice / ...)
//   no-property-assignment  no assigning to or deleting object properties (React refs excepted)
//   require-as-const        module-level object / array constants end with `as const`
// 3. Comments say what they mean
//   no-escaped-backtick-in-comment  a comment writes `code`, not \`code\`
//
// docs.js, front.js and perf.js hold the rest. Test files (*.test.ts / *.test.tsx) are exempt
// from the rules that build fixtures by mutation.

const UTILS_DIRECTORY = /(^|[\\/])utils[\\/]/
const UTILS_FILE = /(^|[\\/])utils\.tsx?$/

import { docRules } from './docs.js'
import { frontRules } from './front.js'
import { TEST_FILE, getFilename, sourceText } from './helpers.js'
import { perfRules } from './perf.js'

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------

const plugin = {
  meta: { name: 'custom' },
  rules: {
    ...docRules,
    ...frontRules,
    ...perfRules,
    // =========================================================================
    // 1. Name modules for what they do
    // =========================================================================

    // Why: a `utils` module becomes a drawer anything can be dropped into. Name a module for
    //      what it does, so its name says what is in it.
    //   NG: src/utils/index.ts
    //   OK: src/schema/strip-imports.ts
    'no-utils-module': {
      meta: { docs: { description: 'no module may be named utils' } },
      create(context) {
        return {
          Program(node) {
            const filename = getFilename(context)
            if (!UTILS_DIRECTORY.test(filename) && !UTILS_FILE.test(filename)) return
            context.report({
              node,
              message:
                'Do not put code in a `utils` module. Put it in a module named for what it does (`strip-imports.ts`, `layout.ts`), so its name says what is inside.',
            })
          },
        }
      },
    },

    // =========================================================================
    // 2. Do not modify values (build new ones instead)
    // =========================================================================

    // Why: a reassigned variable makes the reader track what it holds at each line.
    //   NG: let total = 0; for (const table of tables) total += table.fields.length
    //   OK: const total = tables.reduce((sum, table) => sum + table.fields.length, 0)
    'no-let': {
      meta: { docs: { description: 'disallow let; build values with const and new values' } },
      create(context) {
        if (TEST_FILE.test(getFilename(context))) return {}
        return {
          VariableDeclaration(node) {
            if (node.kind !== 'let') return
            context.report({
              node,
              message:
                'Do not use `let`. A reassigned variable makes the reader track what it holds at each line. Compute the value once with `const` (map / filter / reduce / a ternary), or return a new value instead of updating the old one.',
            })
          },
        }
      },
    },

    // Why: a comment is read as written. `\`` there is a backslash and a backtick, left by text
    //      that went through a script's escaping: the comment's code spans no longer render.
    //   NG: // What \`djangoer er\` decides
    //   OK: // What `djangoer er` decides
    //   OK: // `sql\`CURRENT_TIMESTAMP\``   (a backtick inside a code span is written escaped)
    'no-escaped-backtick-in-comment': {
      meta: {
        docs: { description: 'a comment writes a backtick as it is, outside its code spans' },
      },
      create(context) {
        const COMMENT_LINE = /^\s*(\/\/|\/\*\*|\*)/
        // Whether `\`` appears outside the comment's code spans: a span opens and closes at an
        // unescaped backtick, and an escaped one inside it belongs to the code.
        function strayEscape(line) {
          let open = false
          for (let i = 0; i < line.length; i++) {
            if (line[i] === '\\' && line[i + 1] === '`') {
              if (!open) return true
              i++
            } else if (line[i] === '`') {
              open = !open
            }
          }
          return false
        }
        return {
          Program(node) {
            const lines = sourceText(context).split('\n')
            for (const [index, line] of lines.entries()) {
              if (!COMMENT_LINE.test(line) || !strayEscape(line)) continue
              context.report({
                node,
                loc: {
                  start: { line: index + 1, column: 0 },
                  end: { line: index + 1, column: line.length },
                },
                message:
                  'A comment shows `\\`` as a backslash and a backtick. Write the backtick as it is (`code`); escape one only inside a code span.',
              })
            }
          },
        }
      },
    },
    'no-array-mutation': {
      meta: { docs: { description: 'disallow in-place array mutation methods' } },
      create(context) {
        if (TEST_FILE.test(getFilename(context))) return {}
        const instead = {
          push: '[...items, item]',
          pop: 'items.slice(0, -1) / items.at(-1)',
          shift: 'items.slice(1) / items[0]',
          unshift: '[item, ...items]',
          splice: 'items.toSpliced(...)',
          sort: 'items.toSorted(...)',
          reverse: 'items.toReversed()',
          fill: 'Array.from({ length }, () => value)',
          copyWithin: 'a new array built with slice / spread',
        }
        return {
          CallExpression(node) {
            const callee = node.callee
            if (
              callee.type !== 'MemberExpression' ||
              callee.computed ||
              callee.property.type !== 'Identifier'
            ) {
              return
            }
            const name = callee.property.name
            if (!Object.hasOwn(instead, name)) return
            context.report({
              node,
              message: `Do not mutate an array in place with \`.${name}()\`. Anyone holding the same array sees the change. Build a new array instead: ${instead[name]}.`,
            })
          },
        }
      },
    },

    // Why: `const` does not stop an object's contents from changing under whoever holds it.
    //   NG: const row = { id }; row.id = next
    //   NG: delete row.password
    //   OK: const row = { ...previous, id: next }
    //   OK: const { password, ...rest } = row
    // React refs (`ref.current = …`) and the DOM behind them (`inputRef.current.value = ''`) are
    // exempt: a ref is a box meant to be written, and the DOM is driven imperatively.
    'no-property-assignment': {
      meta: { docs: { description: 'disallow assigning to or deleting object properties' } },
      create(context) {
        if (TEST_FILE.test(getFilename(context))) return {}
        const message =
          'Do not modify an object property. Build a new object instead (`{ ...value, field }`, or destructure with `const { field, ...rest } = value` to drop one). Only React refs (`ref.current = …`, `inputRef.current.value = …`) are exempt.'
        function isCurrent(node) {
          return (
            node.type === 'MemberExpression' &&
            !node.computed &&
            node.property.type === 'Identifier' &&
            node.property.name === 'current'
          )
        }
        function isRefCurrent(node) {
          return isCurrent(node) || (node.type === 'MemberExpression' && isCurrent(node.object))
        }
        return {
          AssignmentExpression(node) {
            if (node.left.type === 'MemberExpression' && !isRefCurrent(node.left)) {
              context.report({ node, message })
            }
          },
          UpdateExpression(node) {
            if (node.argument.type === 'MemberExpression' && !isRefCurrent(node.argument)) {
              context.report({ node, message })
            }
          },
          UnaryExpression(node) {
            if (node.operator === 'delete') context.report({ node, message })
          },
        }
      },
    },

    // Why: a table of constants is not meant to change, so the type should say so too.
    //      `as const` makes it readonly and keeps its literal types.
    //   NG: const MODULE_EXTENSIONS = ['.ts', '.mts']
    //   OK: const MODULE_EXTENSIONS = ['.ts', '.mts'] as const
    //   OK: const LABELS = { one: '1' } as const satisfies Record<string, string>
    // Strings and numbers need nothing: a `const` primitive is already its literal type.
    'require-as-const': {
      meta: {
        docs: { description: 'module-level object / array constants must end with as const' },
      },
      create(context) {
        if (TEST_FILE.test(getFilename(context))) return {}
        function isAsConst(node) {
          return (
            node.type === 'TSAsExpression' &&
            node.typeAnnotation.type === 'TSTypeReference' &&
            node.typeAnnotation.typeName.type === 'Identifier' &&
            node.typeAnnotation.typeName.name === 'const'
          )
        }
        // `( … )` and `satisfies T` are looked through: `{ … } as const satisfies T` passes,
        // `{ … } satisfies T` does not.
        function unwrap(node) {
          if (node.type === 'ParenthesizedExpression') return unwrap(node.expression)
          if (node.type === 'TSSatisfiesExpression') return unwrap(node.expression)
          return node
        }
        return {
          VariableDeclarator(node) {
            const declaration = node.parent
            const scope = declaration.parent
            if (declaration.kind !== 'const' || !node.init) return
            // An annotated constant has the type its annotation gives it (a library's options
            // object, a `{ readonly [key: string]: string }`): `as const` would not change it.
            if (node.id.typeAnnotation) return
            const atTop =
              scope.type === 'Program' ||
              (scope.type === 'ExportNamedDeclaration' && scope.parent.type === 'Program')
            if (!atTop) return
            const inner = unwrap(node.init)
            if (isAsConst(inner)) return
            if (inner.type !== 'ObjectExpression' && inner.type !== 'ArrayExpression') return
            context.report({
              node: node.init,
              message: `Add \`as const\` to this ${inner.type === 'ObjectExpression' ? 'object' : 'array'} literal (a module-level constant), so it is typed readonly and cannot be modified later. With \`satisfies\`, write \`{ … } as const satisfies T\`.`,
            })
          },
        }
      },
    },
  },
}

export default plugin
