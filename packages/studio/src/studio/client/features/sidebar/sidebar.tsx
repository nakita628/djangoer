import { useLocation } from '@tanstack/react-router'
import { PaletteButton, shortcutLabel, SidebarFrame } from 'er-studio-react'
import type { NavItem, StatusLine } from 'er-studio-react'
import {
  LuBook,
  LuBraces,
  LuFileText,
  LuGitCompare,
  LuList,
  LuTable,
  LuTerminal,
  LuZap,
} from 'react-icons/lu'

import { studioLink } from '../../components/studio-link.js'
import { useDb } from '../../hooks/index.js'
import { useUiStore } from '../../lib/store.js'
import { modelSections } from './sections.js'

type Schema = {
  readonly models: readonly { readonly name: string; readonly app: string }[]
  readonly enums: readonly { readonly name: string }[]
}

type Database = {
  readonly connected: boolean
  readonly dialect: string | null
  readonly url: string | null
  readonly error: string | null
}

const PAGES = [
  { id: 'schema', label: 'Schema', icon: <LuGitCompare />, path: '/' },
  { id: 'source', label: 'models.py', icon: <LuFileText />, path: '/source' },
  { id: 'sql', label: 'SQL', icon: <LuTerminal />, path: '/sql' },
  { id: 'client', label: 'Django ORM', icon: <LuBraces />, path: '/client' },
  { id: 'docs', label: 'Docs', icon: <LuBook />, path: '/docs' },
] as const

const BRAND = {
  name: 'Djangoer Studio',
  icon: <LuZap size={18} />,
  target: { kind: 'page', id: 'schema' },
} as const

const CONNECTION_LABELS = {
  live: 'Watching',
  offline: 'Disconnected',
  connecting: 'Connecting',
} as const

// Green while followed, red when lost, grey while waiting.
const CONNECTION_STATES = { live: 'on', offline: 'warn', connecting: 'off' } as const

/** The platform the browser names, or none outside a browser, where there is no navigator. */
function platformOf(browser: { readonly platform: string } | undefined) {
  return browser?.platform ?? ''
}

function databaseLabel(db: Database | null) {
  if (db === null) return 'Database: checking…'
  if (db.connected) return `${db.dialect ?? 'database'} · ${db.url ?? ''}`
  return 'Database not reachable'
}

/** The page a path is on: the diagram's only at `/` itself, every other one under its own path. */
function pageItems(pathname: string): readonly NavItem[] {
  return PAGES.map(({ id, label, icon, path }) => ({
    id,
    label,
    icon,
    target: { kind: 'page', id },
    active: path === '/' ? pathname === '/' : pathname.startsWith(path),
  }))
}

/**
 * Studio's sidebar on er-studio-react's frame: the pages, the models of the project under the app
 * each belongs to, its enums, and whether the project and the database are being followed.
 */
export function Sidebar({
  schema,
  schemaPath,
  onHide,
}: {
  readonly schema: Schema | null
  readonly schemaPath: string | null
  readonly onHide: () => void
}) {
  const connection = useUiStore((s) => s.connection)
  const theme = useUiStore((s) => s.theme)
  const toggleTheme = useUiStore((s) => s.toggleTheme)
  const setPaletteOpen = useUiStore((s) => s.setPaletteOpen)
  const database = useDb().data ?? null
  const connected = database?.connected ?? false
  const pathname = decodeURIComponent(useLocation({ select: (location) => location.pathname }))
  const enums: readonly NavItem[] = (schema?.enums ?? []).map(({ name }) => ({
    id: name,
    label: name,
    icon: <LuList size={15} />,
    target: { kind: 'enum', name },
    active: pathname === `/enums/${name}`,
  }))
  const status: readonly StatusLine[] = [
    {
      id: 'schema',
      label: [CONNECTION_LABELS[connection], schemaPath]
        .filter((part) => part !== null && part !== '')
        .join(' · '),
      state: CONNECTION_STATES[connection],
    },
    {
      id: 'database',
      label: databaseLabel(database),
      state: connected ? 'on' : 'off',
      ...(database?.error === null || database?.error === undefined
        ? {}
        : { title: database.error }),
    },
  ]
  return (
    <SidebarFrame
      brand={BRAND}
      theme={theme}
      onToggleTheme={toggleTheme}
      onHide={onHide}
      search={
        <PaletteButton
          shortcut={shortcutLabel('k', platformOf(globalThis.navigator))}
          label="Search the schema"
          onPress={() => {
            setPaletteOpen(true)
          }}
        />
      }
      pages={pageItems(pathname)}
      sections={[
        ...modelSections(schema?.models ?? []).map(({ title, models }) => ({
          title,
          items: models.map(({ name }) => ({
            id: name,
            label: name,
            icon: <LuTable size={15} />,
            target: { kind: 'model', name } as const,
            active: pathname === `/models/${name}`,
          })),
        })),
        ...(enums.length > 0 ? [{ title: 'Enums', items: enums }] : []),
      ]}
      status={status}
      link={studioLink}
    />
  )
}
