import { describe, expect, it } from 'vite-plus/test'

import { actionOf, originOf } from './canvas-schema.js'

describe('actionOf', () => {
  it.each([
    ['CASCADE', 'Cascade'],
    ['SET_NULL', 'SetNull'],
    ['DO_NOTHING', 'DoNothing'],
    [null, null],
  ])('writes %s as %s', (action, expected) => {
    expect(actionOf(action)).toBe(expected)
  })
})

describe('originOf', () => {
  it('draws a foreign key the database checks solid', () => {
    expect(originOf({ origin: 'inferred', constrained: true })).toBe('inferred')
  })

  it('dashes what no constraint backs: db_constraint=False, a generic relation', () => {
    expect(originOf({ origin: 'inferred', constrained: false })).toBe('annotated')
    expect(originOf({ origin: 'generic', constrained: false })).toBe('annotated')
  })

  it('keeps a many-to-many without through a kind of its own', () => {
    expect(originOf({ origin: 'implicit-many-to-many', constrained: true })).toBe(
      'implicit-many-to-many',
    )
  })
})
