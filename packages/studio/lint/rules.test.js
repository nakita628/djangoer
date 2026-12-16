// The custom rules run against small sources, as oxlint runs them: each node is visited with its
// `parent` set, `:exit` visitors after its children. Each case says what a rule reports, and what
// it must leave alone.
import { parseSync } from 'oxc-parser'
import { describe, expect, it } from 'vite-plus/test'

import plugin from './custom.js'

function lint(name, code, filename = 'src/studio/client/features/data/x.tsx', options = []) {
  const rule = plugin.rules[name]
  const { program } = parseSync(filename, code, { lang: 'tsx', sourceType: 'module' })
  const reports = []
  const visitors = rule.create({
    filename,
    options,
    sourceCode: { text: code },
    report: (descriptor) => reports.push(descriptor),
  })
  function visit(node, parent) {
    if (!node || typeof node.type !== 'string') return
    Object.defineProperty(node, 'parent', { value: parent, enumerable: false, configurable: true })
    visitors[node.type]?.(node)
    for (const key of Object.keys(node)) {
      const child = node[key]
      if (Array.isArray(child)) for (const each of child) visit(each, node)
      else if (child && typeof child.type === 'string') visit(child, node)
    }
    visitors[`${node.type}:exit`]?.(node)
  }
  visit(program, null)
  return reports.length
}

describe('no-lookup-in-loop', () => {
  it.each([
    ['a find by key in an outer list', 'models.map((m) => relations.find((r) => r.to === m.name))'],
    ['an includes of a per-turn value', 'names.filter((n) => !taken.includes(n))'],
    [
      "a find in an object's entries",
      'keys.map((k) => Object.entries(cols).find(([n]) => n === k))',
    ],
    [
      'a lookup in a for-of body',
      'for (const m of models) { relations.some((r) => r.to === m.name) }',
    ],
  ])('reports %s', (_, code) => {
    expect(lint('no-lookup-in-loop', code)).toBe(1)
  })

  it.each([
    ["a search of the item's own list", 'models.map((m) => m.fields.find((f) => f.isId))'],
    ['a search by overlap, which has no key', 'boxes.map((b) => cards.filter((c) => meets(b, c)))'],
    ['a lookup outside any loop', 'relations.find((r) => r.to === name)'],
    ['the iterable of a for-of', 'for (const r of relations.filter((r) => r.to === x)) use(r)'],
    ['a test file', 'models.map((m) => relations.find((r) => r.to === m.name))'],
  ])('leaves alone %s', (label, code) => {
    const file = label === 'a test file' ? 'src/x.test.ts' : undefined
    expect(lint('no-lookup-in-loop', code, file)).toBe(0)
  })
})

describe('no-accumulator-copy', () => {
  it.each([
    [
      'a spread of a part of the accumulator',
      'xs.reduce((s, x) => ({ rows: [...s.rows, x] }), init)',
    ],
    [
      'a spread of a destructured accumulator',
      'xs.reduce(({ rows }, x) => ({ rows: [...rows, x] }), init)',
    ],
  ])('reports %s', (_, code) => {
    expect(lint('no-accumulator-copy', code)).toBe(1)
  })

  it.each([
    ['a running number', 'xs.reduce((sum, x) => sum + x, 0)'],
    ['a spread of the item', 'xs.reduce((s, x) => ({ ...x, n: s.n + 1 }), init)'],
    ['a spread in a map', 'xs.map((x) => [...x.parts])'],
  ])('leaves alone %s', (_, code) => {
    expect(lint('no-accumulator-copy', code)).toBe(0)
  })
})

describe('no-invariant-construction', () => {
  it('reports a Set built from values the loop does not change', () => {
    expect(lint('no-invariant-construction', 'rows.filter((r) => new Set(ids).has(r.id))')).toBe(1)
  })

  it.each([
    ['a RegExp built from the item', 'rows.filter((r) => new RegExp(r.name, "u").test(s))'],
    [
      'a copy of a collection the loop fills',
      'while (go) { use(new Map(slots)); slots.set(k, 1) }',
    ],
    [
      "a Set inside an error's message",
      'for (const x of xs) fail(new XError(`${[...new Set(ys)]}`))',
    ],
    [
      'a Set built once, before the loop',
      'const s = new Set(ids); rows.filter((r) => s.has(r.id))',
    ],
  ])('leaves alone %s', (_, code) => {
    expect(lint('no-invariant-construction', code)).toBe(0)
  })
})

describe('no-escaped-backtick-in-comment', () => {
  it.each([
    ['a line comment', '// What \\`djangoer er\\` decides\nconst a = 1;'],
    ['a doc comment', '/**\n * The \\`url\\` of the config.\n */\nconst a = 1;'],
  ])('reports %s', (_, code) => {
    expect(lint('no-escaped-backtick-in-comment', code)).toBe(1)
  })

  it.each([
    ['a backtick as it is', '// What `djangoer er` decides\nconst a = 1;'],
    [
      'an escaped backtick inside a code span',
      '// (`sql\\`CURRENT_TIMESTAMP\\``) fills it\nconst a = 1;',
    ],
    ['an escaped backtick in a template literal', 'const a = `say \\`hi\\``;'],
  ])('leaves alone %s', (_, code) => {
    expect(lint('no-escaped-backtick-in-comment', code)).toBe(0)
  })
})

describe('require-tsdoc', () => {
  it('reports an exported function with no TSDoc', () => {
    expect(lint('require-tsdoc', 'export function inputOf(field) { return field }')).toBe(1)
    expect(lint('require-tsdoc', '// a note\nexport const inputOf = (field) => field')).toBe(1)
  })

  it.each([
    [
      'a documented function',
      '/** The editor of a field. */\nexport function inputOf(field) { return field }',
    ],
    ['a function that is not exported', 'function inputOf(field) { return field }'],
    ['an exported constant', 'export const LIMIT = 10'],
  ])('leaves alone %s', (_, code) => {
    expect(lint('require-tsdoc', code)).toBe(0)
  })
})

describe('no-let, no-array-mutation, no-property-assignment, require-as-const', () => {
  it.each([
    ['no-let', 'let count = 0'],
    ['no-array-mutation', 'rows.push(row)'],
    ['no-property-assignment', "model.name = 'Post'"],
    ['require-as-const', 'const KINDS = { a: 1 }'],
  ])('%s reports', (rule, code) => {
    expect(lint(rule, code)).toBe(1)
  })

  it.each([
    ['no-let', 'const count = 0'],
    ['no-array-mutation', 'const next = [...rows, row]'],
    ['no-property-assignment', 'ref.current = node'],
    ['require-as-const', 'const KINDS = { a: 1 } as const'],
    ['require-as-const', 'const OPTIONS: Options = { a: 1 }'],
    ['require-as-const', 'function f() { const local = { a: 1 }; return local }'],
  ])('%s leaves alone %s', (rule, code) => {
    expect(lint(rule, code)).toBe(0)
  })
})

describe('front-no-fetch', () => {
  it('reports a bare fetch', () => {
    expect(lint('front-no-fetch', "const res = await fetch('/api/schema')")).toBe(1)
    expect(lint('front-no-fetch', 'globalThis.fetch(url)')).toBe(1)
  })

  it('leaves alone the generated client and tests', () => {
    expect(lint('front-no-fetch', 'api.schema.$get()')).toBe(0)
    expect(lint('front-no-fetch', 'fetch(url)', 'src/x.test.ts')).toBe(0)
  })
})

describe('front-no-cross-feature', () => {
  const file = 'src/studio/client/features/sql/sql-view.tsx'
  const code = "import { SchemaCanvas } from '../schema/schema-view.js'"

  it('reports a feature importing another', () => {
    expect(lint('front-no-cross-feature', code, file)).toBe(1)
  })

  it.each([
    ['a feature it is listed to build on', code, file, [{ allow: { sql: ['schema'] } }]],
    ['its own modules', "import { analyze } from './analysis.js'", file, []],
    ['what every feature shares', "import { useSchema } from '../../hooks/index.js'", file, []],
    ['a route, which composes features', code, 'src/studio/client/routes/sql.tsx', []],
  ])('leaves alone %s', (_, source, filename, options) => {
    expect(lint('front-no-cross-feature', source, filename, options)).toBe(0)
  })
})

describe('front-no-interactive-nesting', () => {
  it('reports a button inside a link', () => {
    expect(
      lint('front-no-interactive-nesting', "<Link to='/sql'><Button>Open</Button></Link>"),
    ).toBe(1)
    expect(
      lint('front-no-interactive-nesting', "<a href='/'><span><button>Go</button></span></a>"),
    ).toBe(1)
  })

  it('leaves alone a link or a button on its own', () => {
    expect(
      lint(
        'front-no-interactive-nesting',
        "<div><Button>Open</Button><Link to='/'>Home</Link></div>",
      ),
    ).toBe(0)
  })
})

describe('front-hover-only-visibility', () => {
  it.each([
    ['<i className="opacity-0 group-hover:opacity-100" />'],
    ['<i className="invisible hover:visible" />'],
    ['<i className={`opacity-0 group-hover/row:opacity-100 ${extra}`} />'],
  ])('reports %s', (code) => {
    expect(lint('front-hover-only-visibility', code)).toBe(1)
  })

  it('leaves alone what is always there', () => {
    expect(lint('front-hover-only-visibility', '<i className="text-muted hover:text-ink" />')).toBe(
      0,
    )
  })
})
