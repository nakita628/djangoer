import { Button, buttonVariants, SearchField, Tabs, Tooltip } from '@heroui/react'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { DataGrid } from 'er-data-react'
import type { DataRow } from 'er-data-react'
import { DetailsPanel, FieldsTable, relationsOf, useDebounced } from 'er-studio-react'
import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { LuArrowRight, LuFileText, LuGitCompare, LuInfo } from 'react-icons/lu'

import { studioLink } from '../../components/studio-link.js'
import {
  getDbKey,
  getDbRowsModelNameQueryOptions,
  useDb,
  useDeleteDbRowsModelName,
  usePatchDbRowsModelName,
  usePostDbRowsModelName,
} from '../../hooks/index.js'
import { problemMessage } from '../../lib/problem.js'
import { useUiStore } from '../../lib/store.js'
import { hasText } from '../../lib/text.js'
import { canvasSchema } from '../schema/canvas-schema.js'
import type { ApiSchema } from '../schema/canvas-schema.js'
import { dataFields } from './model.js'

/** How long the box may go on being typed in before the query behind it is worth a round trip. */
const SEARCH_DELAY_MS = 250

/** The rows a page of the grid holds: er-data-react's own page size, asked of the server. */
const PAGE_SIZE = 100

/**
 * A write, failing in the words of the API when it fails: a broken constraint, a value that is
 * not a number. The grid shows what it is rejected with.
 */
async function written(write: Promise<unknown>) {
  const [outcome] = await Promise.allSettled([write])
  if (outcome.status === 'rejected') {
    throw new Error(problemMessage(outcome.reason), { cause: outcome.reason })
  }
}

/** What the data tab shows: why there are no rows, or the grid once there are. */
function RowsPane({
  connected,
  error,
  failed,
  grid,
}: {
  readonly connected: boolean
  readonly error: string | null
  readonly failed: boolean
  readonly grid: ReactNode
}) {
  if (!connected) {
    return (
      <div className="m-6 rounded-[10px] border border-line bg-surface p-5 text-muted">
        <div className="mb-1 font-semibold text-ink">Database not reachable</div>
        <pre className="m-0 font-mono text-code whitespace-pre-wrap">
          {error ?? "Check DATABASES in the project's settings."}
        </pre>
      </div>
    )
  }
  if (failed) return <div className="error-box m-6">The rows could not be loaded.</div>
  if (grid === null) return <div className="p-6 text-muted">Loading rows…</div>
  return grid
}

/**
 * A model's page: its rows on er-data-react's grid (read, searched, edited, added and deleted
 * there), its fields on er-studio-react's table, and everything else about it in the panel beside.
 */
export function ModelView({
  schema,
  model,
  tab,
  field,
}: {
  readonly schema: Pick<ApiSchema, 'models' | 'relations' | 'enums'>
  readonly model: ApiSchema['models'][number]
  readonly tab: 'data' | 'fields' | null
  /** A field to open on and point at, as the palette hands one over. */
  readonly field: string | null
}) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const theme = useUiStore((s) => s.theme)
  const database = useDb().data ?? null
  const connected = database?.connected ?? false
  // A link that names a field means the fields, whichever tab the database would have opened.
  const activeTab: 'data' | 'fields' =
    tab ?? (field === null ? (connected ? 'data' : 'fields') : 'fields')
  const [search, setSearch] = useState('')
  const [fieldQuery, setFieldQuery] = useState('')
  const [skip, setSkip] = useState(0)
  const [details, setDetails] = useState(true)
  // The grid's box holds what is being typed; the query behind it settles first, so a table of a
  // million rows is read once per pause rather than once per letter.
  const applied = useDebounced(search, SEARCH_DELAY_MS)

  const rows = useQuery({
    ...getDbRowsModelNameQueryOptions({
      param: { modelName: model.name },
      query: { skip, take: PAGE_SIZE, search: applied },
    }),
    enabled: connected && activeTab === 'data',
    placeholderData: keepPreviousData,
  })
  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: getDbKey() })
  }
  const insert = usePostDbRowsModelName()
  const update = usePatchDbRowsModelName()
  const remove = useDeleteDbRowsModelName()
  const param = { modelName: model.name }
  const page = rows.data ?? null
  const rowKey = page?.key
  const fields = useMemo(
    () => dataFields(model, schema.enums, rowKey ?? []),
    [model, schema.enums, rowKey],
  )
  const relations = useMemo(
    () => relationsOf(model.name, canvasSchema(schema).relations),
    [schema, model.name],
  )
  const indexAttributes = new Set(model.indexes.map((index) => index.attribute))

  const grid =
    page === null ? null : (
      <DataGrid
        table={model.name}
        fields={fields}
        rows={page.rows}
        total={page.total}
        skip={page.skip}
        pageSize={PAGE_SIZE}
        onPage={setSkip}
        search={search}
        onSearchChange={(value) => {
          setSearch(value)
          setSkip(0)
        }}
        loading={rows.isFetching}
        // The columns folded away are remembered per model, and the page is downloaded under its name.
        storageKey={`djangoer-studio:columns:${model.name}`}
        fileName={model.name}
        theme={theme}
        // A failed write rejects with the API's own words, and the grid says so; what was written
        // is read again.
        onInsert={async (values: DataRow) => {
          await written(insert.mutateAsync({ param, json: { values } }))
          await invalidate()
        }}
        onUpdate={async (where: DataRow, values: DataRow) => {
          await written(update.mutateAsync({ param, json: { where, values } }))
          await invalidate()
        }}
        onDelete={async (keys: readonly DataRow[]) => {
          const settled = await Promise.allSettled(
            keys.map((where) => remove.mutateAsync({ param, json: { where } })),
          )
          await invalidate()
          const failures = settled.filter((result) => result.status === 'rejected')
          // The rows of one batch are usually refused for one reason: the first one is shown.
          if (failures.length > 0) {
            throw new Error(
              `${failures.length} ${failures.length === 1 ? 'row' : 'rows'} could not be deleted. ${problemMessage(failures[0]?.reason)}`,
            )
          }
        }}
      />
    )

  return (
    <section
      className={`grid min-h-0 flex-1 overflow-hidden ${details ? 'grid-cols-[minmax(0,1fr)_320px]' : 'grid-cols-[minmax(0,1fr)]'}`}
    >
      <div className="flex min-h-0 min-w-0 flex-col">
        <header className="flex flex-wrap items-center gap-3 border-b border-line bg-surface px-6 py-3">
          <h1 className="page-title">{model.name}</h1>
          {hasText(model.dbName) ? (
            <span className="font-mono text-ui text-muted">{model.dbName}</span>
          ) : null}
          {activeTab === 'fields' ? (
            <SearchField
              className="min-w-[200px] flex-1"
              aria-label="Search every field"
              value={fieldQuery}
              onChange={setFieldQuery}
            >
              <SearchField.Group>
                <SearchField.SearchIcon />
                <SearchField.Input placeholder="Search every field…" />
                <SearchField.ClearButton />
              </SearchField.Group>
            </SearchField>
          ) : null}
          <Link
            className={buttonVariants({ variant: 'ghost' })}
            to="/"
            search={{ focus: model.name }}
          >
            <LuGitCompare size={15} />
            Show in diagram
          </Link>
          <Link
            className={buttonVariants({ variant: 'ghost' })}
            to="/source"
            search={{ focus: model.name }}
          >
            <LuFileText size={15} />
            models.py
          </Link>
          <Tooltip>
            <Button
              variant={details ? 'secondary' : 'ghost'}
              isIconOnly
              className="ml-auto"
              aria-label="Toggle details"
              onPress={() => {
                setDetails((shown) => !shown)
              }}
            >
              <LuInfo />
            </Button>
            <Tooltip.Content>Toggle details</Tooltip.Content>
          </Tooltip>
        </header>
        <div className="flex flex-wrap items-center gap-3 border-b border-line bg-surface px-6 py-2">
          <Tabs
            selectedKey={activeTab}
            onSelectionChange={(key) => {
              void navigate({
                to: '/models/$name',
                params: { name: model.name },
                search: { tab: key === 'fields' ? 'fields' : 'data' },
              })
            }}
          >
            <Tabs.ListContainer className="w-fit">
              <Tabs.List aria-label={`${model.name} views`}>
                <Tabs.Tab id="data">Data</Tabs.Tab>
                <Tabs.Tab id="fields">Fields</Tabs.Tab>
              </Tabs.List>
            </Tabs.ListContainer>
          </Tabs>
        </div>
        {activeTab === 'data' ? (
          <RowsPane
            connected={connected}
            error={database?.error ?? null}
            failed={rows.isError}
            grid={grid}
          />
        ) : (
          <>
            {hasText(model.documentation) ? (
              <p className="m-0 border-b border-line bg-surface-2 px-6 py-2.5 whitespace-pre-wrap text-muted">
                {model.documentation}
              </p>
            ) : null}
            <FieldsTable
              names={schema}
              model={model}
              query={fieldQuery}
              highlight={field}
              link={studioLink}
            />
          </>
        )}
      </div>
      {details ? (
        <DetailsPanel
          model={model}
          relations={relations}
          indexes={model.indexes.map((index) => index.attribute)}
          attributes={model.attributes.filter((attribute) => !indexAttributes.has(attribute))}
          annotations={model.annotations}
          link={studioLink}
          footer={
            <Link
              className="inline-flex items-center gap-1 font-semibold text-accent-text hover:underline"
              to="/source"
              search={{ focus: model.name }}
            >
              Open in models.py <LuArrowRight size={13} />
            </Link>
          }
        />
      ) : null}
    </section>
  )
}
