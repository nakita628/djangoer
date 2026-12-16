import { describe, expect, it } from 'vite-plus/test'

import { inputOf } from './model.js'

describe('inputOf', () => {
  it.each([
    [{ kind: 'scalar', type: 'BigAutoField', isList: false }, 'integer'],
    [{ kind: 'scalar', type: 'FloatField', isList: false }, 'number'],
    [{ kind: 'scalar', type: 'BooleanField', isList: false }, 'boolean'],
    [{ kind: 'enum', type: 'ProductKind', isList: false }, 'enum'],
    // Exact digits, and a key of whatever type the other model has: both go as they were typed.
    [{ kind: 'scalar', type: 'DecimalField', isList: false }, 'text'],
    [{ kind: 'scalar', type: 'ForeignKey', isList: false }, 'text'],
    [{ kind: 'scalar', type: 'IntegerField', isList: true }, 'text'],
  ] as const)('types %o in as %s', (field, expected) => {
    expect(inputOf(field)).toBe(expected)
  })
})
