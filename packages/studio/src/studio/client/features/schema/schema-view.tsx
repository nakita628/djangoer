import { Button, buttonVariants, Tooltip } from '@heroui/react'
import { useNavigate } from '@tanstack/react-router'
import { DiagramToolbar, SchemaCanvas as DiagramCanvas } from 'er-chart-react'
import type {
  DiagramNodeRef,
  LayoutPositions,
  SchemaCanvasActions,
  SchemaHighlight,
} from 'er-chart-react'
import { loadPositions, savePositions } from 'er-studio-react'
import { useCallback, useMemo } from 'react'
import { LuCornerDownRight, LuDownload, LuLayoutGrid, LuRefreshCw, LuSpline } from 'react-icons/lu'

import { useUiStore } from '../../lib/store.js'
import { layoutStorageKey } from '../../lib/wire-style.js'
import { canvasSchema } from './canvas-schema.js'
import type { ApiSchema } from './canvas-schema.js'

/** The schema as text, each a file the server writes: `/api/export/<name>`. */
const TEXT_EXPORTS = [
  { name: 'er.md', label: 'Mermaid', hint: 'Download the ER diagram as a Mermaid block' },
  { name: 'schema.dbml', label: 'DBML', hint: 'Download the schema as DBML' },
  { name: 'docs.md', label: 'Markdown', hint: 'Download the docs of the models as Markdown' },
] as const

// What the wire button says for the style the canvas is drawn in: it names the other one.
const WIRE_SWITCH = {
  curved: {
    label: 'Straight wires',
    hint: 'Run the wires along the grid',
    Icon: LuCornerDownRight,
  },
  orthogonal: { label: 'Curved wires', hint: 'Draw the wires as curves', Icon: LuSpline },
} as const

type Schema = Pick<ApiSchema, 'models' | 'relations' | 'enums' | 'files'>

/**
 * The ER diagram of the models, on er-chart-react's canvas: the cards, the wires, Auto layout and
 * the PNG and SVG downloads are its own, drawn by the same er-chart `djangoer er -o er.svg` writes
 * with. What Studio adds is where the cards were left (per project, in localStorage), the theme
 * and the wire style it is set to, the schema as text, and the way from a card to its page.
 */
export function SchemaCanvas({
  schema,
  focus,
  highlight = null,
  touched = null,
  compact = false,
  onRefresh = null,
}: {
  readonly schema: Schema
  readonly focus: string | null
  /** The card to select, as a click would. */
  readonly highlight?: string | null
  /** The tables a statement touches; the cards it leaves alone fade, the columns it reads are marked. */
  readonly touched?: SchemaHighlight | null
  /** Beside an editor: no minimap, no downloads, and always the diagram. */
  readonly compact?: boolean
  readonly onRefresh?: (() => void) | null
}) {
  const storageKey = layoutStorageKey(schema.files[0]?.path ?? 'schema')
  const theme = useUiStore((s) => s.theme)
  const wireStyle = useUiStore((s) => s.wireStyle)
  const toggleWireStyle = useUiStore((s) => s.toggleWireStyle)
  const navigate = useNavigate()
  // Every autosave produces a new snapshot object; the canvas is handed a new schema only when
  // the models, relations or enums changed, so the cards keep where they were put.
  const structure = JSON.stringify([schema.models, schema.relations, schema.enums])
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- `structure` is the schema, compared by what it draws
  const drawn = useMemo(() => canvasSchema(schema), [structure])
  // Read again whenever the schema is: the canvas takes the positions of the cards it has not
  // drawn yet from here, and keeps the ones it has where they are.
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- `drawn` is what makes the stored layout worth reading again
  const positions = useMemo(() => loadPositions(storageKey), [storageKey, drawn])
  const onPositionsChange = useCallback(
    (next: LayoutPositions) => {
      savePositions(storageKey, next)
    },
    [storageKey],
  )
  const onOpenNode = useCallback(
    ({ kind, name }: DiagramNodeRef) => {
      if (kind === 'model') void navigate({ to: '/models/$name', params: { name }, search: {} })
      else void navigate({ to: '/enums/$name', params: { name } })
    },
    [navigate],
  )
  const toolbar = useCallback(
    (actions: SchemaCanvasActions) => {
      if (compact) {
        return (
          <Button variant="outline" size="sm" onPress={actions.onRelayout}>
            <LuLayoutGrid size={15} />
            Auto layout
          </Button>
        )
      }
      const { label, hint, Icon } = WIRE_SWITCH[wireStyle]
      return (
        <div className="flex flex-wrap justify-end gap-2">
          {onRefresh ? (
            <Button variant="ghost" className="bg-surface" onPress={onRefresh}>
              <LuRefreshCw size={15} />
              Refresh
            </Button>
          ) : null}
          <Tooltip>
            <Button variant="outline" onPress={toggleWireStyle}>
              <Icon size={15} />
              {label}
            </Button>
            <Tooltip.Content>{hint}</Tooltip.Content>
          </Tooltip>
          {/* Written by the server, from the project's own models: the same files
              `djangoer er` and `djangoer docs` write. */}
          {TEXT_EXPORTS.map((file) => (
            <Tooltip key={file.name}>
              <a
                href={`/api/export/${file.name}`}
                download={file.name}
                className={buttonVariants({ variant: 'outline' })}
              >
                <LuDownload size={15} />
                {file.label}
              </a>
              <Tooltip.Content>{file.hint}</Tooltip.Content>
            </Tooltip>
          ))}
          <DiagramToolbar
            onExportPng={actions.onExportPng}
            onExportSvg={actions.onExportSvg}
            onRelayout={actions.onRelayout}
            isEmpty={actions.isEmpty}
            isExporting={actions.isExporting}
          />
        </div>
      )
    },
    [compact, onRefresh, toggleWireStyle, wireStyle],
  )
  return (
    <div className="relative min-h-0 flex-1">
      <DiagramCanvas
        // The layout of another project is another canvas: the cards start where that project's
        // were left, not where this one's are.
        key={storageKey}
        schema={drawn}
        positions={positions}
        onPositionsChange={onPositionsChange}
        theme={theme}
        wireStyle={wireStyle}
        focus={focus}
        selected={highlight}
        touched={touched}
        onOpenNode={onOpenNode}
        toolbar={toolbar}
        fileName="schema"
        minimap={!compact}
        view={compact ? 'diagram' : 'auto'}
      />
    </div>
  )
}

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`
}

/** The schema page: every model of the project on one diagram. */
export function SchemaView({
  schema,
  focus,
  onRefresh,
}: {
  readonly schema: Schema
  readonly focus: string | null
  readonly onRefresh: () => void
}) {
  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <header className="flex flex-wrap items-center gap-3.5 border-b border-line bg-surface px-6 py-3.5">
        <h1 className="page-title">Schema</h1>
        <span className="text-lead text-muted">
          {plural(schema.models.length, 'model', 'models')} ·{' '}
          {plural(schema.relations.length, 'relation', 'relations')}
          {schema.enums.length > 0 ? ` · ${plural(schema.enums.length, 'enum', 'enums')}` : ''}
        </span>
      </header>
      <SchemaCanvas schema={schema} focus={focus} onRefresh={onRefresh} />
    </section>
  )
}
