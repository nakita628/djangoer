// Rules for the pages: how they reach the API, how features depend on one another, and what a
// person on a touch screen or a keyboard can reach. Ported from the `custom` plugin of
// hakodate-developer-conference.
//
//   front-no-fetch               the API is called through the generated client, not `fetch`
//   front-no-cross-feature       a feature imports only the features it is listed to build on
//   front-no-interactive-nesting no button inside a link
//   front-hover-only-visibility  nothing is shown on hover alone
import { TEST_FILE, getFilename } from './helpers.js'

const FEATURE = /(^|[\\/])client[\\/]features[\\/]([^\\/]+)[\\/]/u

function jsxName(opening) {
  return opening.name.type === 'JSXIdentifier' ? opening.name.name : null
}

function isFetchCall(callee) {
  if (callee.type === 'Identifier') return callee.name === 'fetch'
  return (
    callee.type === 'MemberExpression' &&
    !callee.computed &&
    callee.property.name === 'fetch' &&
    callee.object.type === 'Identifier' &&
    (callee.object.name === 'globalThis' || callee.object.name === 'window')
  )
}

export const frontRules = {
  // Why: a request made through the generated client (api/index.ts) or its hooks takes its path,
  //      its body and its answer from the contract. A bare `fetch` has none of them.
  //   NG: const res = await fetch('/api/schema')
  //   OK: const { data } = useSchema()
  'front-no-fetch': {
    meta: { docs: { description: 'the API is called through the generated client, not fetch' } },
    create(context) {
      if (TEST_FILE.test(getFilename(context))) return {}
      return {
        CallExpression(node) {
          if (!isFetchCall(node.callee)) return
          context.report({
            node,
            message:
              'Do not call fetch from the pages. Use the generated hooks (hooks/index.ts) or the client (api/index.ts), so paths, bodies and answers come from the contract.',
          })
        },
      }
    },
  },

  // Why: a feature that any other may import is read with all of them open. The features a
  //      feature builds on are listed (the rule's `allow` option: `{ sql: ["schema"] }`), and a
  //      route composes the rest.
  //   NG: features/data/model-view.tsx   import { SqlView } from '../sql/sql-view.js'
  //   OK: features/sql/sql-view.tsx      import { SchemaCanvas } from '../schema/schema-view.js'
  //       (with `sql: ["schema"]` listed)
  'front-no-cross-feature': {
    meta: {
      docs: { description: 'a feature imports only the features it is listed to build on' },
      schema: [
        {
          type: 'object',
          properties: {
            allow: {
              type: 'object',
              additionalProperties: { type: 'array', items: { type: 'string' } },
            },
          },
          additionalProperties: false,
        },
      ],
    },
    create(context) {
      const own = FEATURE.exec(getFilename(context))?.[2]
      if (own === undefined) return {}
      const allowed = new Set(context.options?.[0]?.allow?.[own] ?? [])
      function check(node) {
        const source = node.source?.value
        if (typeof source !== 'string') return
        const target = /^\.\.\/(?!\.\.)([^/]+)\//u.exec(source)?.[1]
        if (target === undefined || target === own || allowed.has(target)) return
        context.report({
          node: node.source,
          message: `Feature \`${own}\` must not import feature \`${target}\`. Compose features in a route, or list \`${target}\` under \`${own}\` in the rule's \`allow\` option if \`${own}\` is built on it.`,
        })
      }
      return {
        ImportDeclaration: check,
        ExportNamedDeclaration: check,
        ExportAllDeclaration: check,
      }
    },
  },

  // Why: a button inside a link is invalid HTML: Tab stops twice and it is announced twice.
  //   NG: <Link to="/sql"><Button>Open</Button></Link>
  //   OK: <Link to="/sql" className="…">Open</Link>
  'front-no-interactive-nesting': {
    meta: { docs: { description: 'no button inside a link' } },
    create(context) {
      return {
        JSXOpeningElement(node) {
          const name = jsxName(node)
          if (name !== 'Button' && name !== 'button') return
          for (let current = node.parent?.parent; current; current = current.parent) {
            if (current.type !== 'JSXElement') continue
            const outer = jsxName(current.openingElement)
            if (outer !== 'Link' && outer !== 'a') continue
            context.report({
              node,
              message: `Do not put a <${name}> inside a <${outer}>. Nested interactive elements are invalid HTML and are announced and focused twice. Style the link itself as a button instead.`,
            })
            return
          }
        },
      }
    },
  },

  // Why: a touch screen has no hover, so what is shown on hover alone is never found there.
  //   NG: className="opacity-0 group-hover:opacity-100"
  //   OK: className="text-muted hover:text-ink"   // always there; hover changes its look
  'front-hover-only-visibility': {
    meta: { docs: { description: 'nothing is shown on hover alone' } },
    create(context) {
      // The text of className="…" or className={`…`}, outside its ${}.
      function classText(value) {
        if (value?.type === 'Literal' && typeof value.value === 'string') return value.value
        if (
          value?.type === 'JSXExpressionContainer' &&
          value.expression.type === 'TemplateLiteral'
        ) {
          return value.expression.quasis.map((quasi) => quasi.value.raw).join(' ')
        }
        return null
      }
      return {
        JSXAttribute(node) {
          if (node.name.type !== 'JSXIdentifier' || node.name.name !== 'className') return
          const text = classText(node.value)
          if (text === null) return
          const classes = text.split(/\s+/u)
          const hidden = classes.includes('opacity-0') || classes.includes('invisible')
          const onHover = classes.some((name) =>
            /^(group|peer)?(\/[\w-]+)?-?hover(\/[\w-]+)?:(opacity-100|visible)$/u.test(name),
          )
          if (!hidden || !onHover) return
          context.report({
            node,
            message:
              'This element is only shown on hover. Touch screens have no hover, so the action stays undiscoverable. Show it all the time and use hover only to change its look.',
          })
        },
      }
    },
  },
}
