import { useNavigate } from '@tanstack/react-router'
import { CommandPalette, schemaEntries } from 'er-studio-react'
import type { PaletteEntry, PaletteSchema } from 'er-studio-react'
import { useMemo } from 'react'
import { LuBook, LuBraces, LuFileText, LuGitCompare, LuTerminal } from 'react-icons/lu'

import { useUiStore } from '../../lib/store.js'

/**
 * Jump to any page, model, enum or field by name, on er-studio-react's palette: Studio gives it
 * its pages and where each entry of the schema opens. Mounted once by the shell, so the chord
 * reaches it from every page.
 */
export function StudioPalette({ schema }: { readonly schema: PaletteSchema | null }) {
  const open = useUiStore((s) => s.paletteOpen)
  const setPaletteOpen = useUiStore((s) => s.setPaletteOpen)
  const navigate = useNavigate()
  const entries = useMemo<readonly PaletteEntry[]>(
    () => [
      {
        id: 'page:schema',
        label: 'Schema',
        kind: 'Page',
        icon: <LuGitCompare />,
        go: () => {
          void navigate({ to: '/', search: {} })
        },
      },
      {
        id: 'page:source',
        label: 'models.py',
        kind: 'Page',
        icon: <LuFileText />,
        go: () => {
          void navigate({ to: '/source', search: {} })
        },
      },
      {
        id: 'page:sql',
        label: 'SQL',
        kind: 'Page',
        icon: <LuTerminal />,
        go: () => {
          void navigate({ to: '/sql', search: {} })
        },
      },
      {
        id: 'page:client',
        label: 'Django ORM',
        kind: 'Page',
        icon: <LuBraces />,
        go: () => {
          void navigate({ to: '/client' })
        },
      },
      {
        id: 'page:docs',
        label: 'Docs',
        kind: 'Page',
        icon: <LuBook />,
        go: () => {
          void navigate({ to: '/docs' })
        },
      },
      ...schemaEntries(schema, {
        model: (name) => {
          void navigate({ to: '/models/$name', params: { name }, search: {} })
        },
        enumeration: (name) => {
          void navigate({ to: '/enums/$name', params: { name } })
        },
        field: (model, field) => {
          void navigate({
            to: '/models/$name',
            params: { name: model },
            search: { tab: 'fields', field },
          })
        },
      }),
    ],
    [schema, navigate],
  )
  return (
    <CommandPalette
      entries={entries}
      open={open}
      onOpenChange={setPaletteOpen}
      label="Search the schema"
      placeholder="Search pages, models, enums and fields…"
    />
  )
}
