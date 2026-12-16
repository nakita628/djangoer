import { describe, expect, it } from 'vite-plus/test'

import { modelSections } from './sections.js'

describe('modelSections', () => {
  it('keeps the models of one app under one heading', () => {
    const models = [
      { name: 'Post', app: 'blog' },
      { name: 'Tag', app: 'blog' },
    ]
    expect(modelSections(models)).toStrictEqual([{ title: 'Models', models }])
    expect(modelSections([])).toStrictEqual([{ title: 'Models', models: [] }])
  })

  it('gives each app its own section, in the order the schema lists them', () => {
    const post = { name: 'Post', app: 'blog' }
    const user = { name: 'User', app: 'auth' }
    const tag = { name: 'Tag', app: 'blog' }
    expect(modelSections([post, user, tag])).toStrictEqual([
      { title: 'Models · blog', models: [post, tag] },
      { title: 'Models · auth', models: [user] },
    ])
  })
})
