import { Button, Kbd, Tooltip } from '@heroui/react'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { ConfirmDialog } from 'er-data-react'
import {
  CopyButton,
  copyText,
  DiagnosticsList,
  ResultPane,
  SplitPane,
  touchedHighlight,
  useDebounced,
} from 'er-studio-react'
import type { SentStatement } from 'er-studio-react'
import type { editor as MonacoEditor } from 'monaco-editor/editor/editor.api.js'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { LuCopy, LuPlay, LuWandSparkles } from 'react-icons/lu'

import { useClient, useDb, usePostClientRun, useSchema } from '../../hooks/index.js'
import { problemMessage } from '../../lib/problem.js'
import { useUiStore } from '../../lib/store.js'
import { SchemaCanvas } from '../schema/schema-view.js'
import { ClientEditor } from './client-editor.js'
import { readAnalysis, useClientAnalysis, useClientPreview, useTypeCheck } from './queries.js'

// How the page is shared out: the editor above its result and SQL, and the schema the whole
// height of the other side, to be looked at while the call is written.
const PANES_KEY = 'djangoer-studio:client-panes'
const EDITOR_KEY = 'djangoer-studio:client-editor-height'
const ANALYZE_DEBOUNCE_MS = 250

/** What a run or a preview came back with, as er-studio-react's result pane reads it. */
function sent<Run extends { readonly queries: readonly SentStatement[] }>(data: Run) {
  return { ...data, statements: data.queries }
}

/** Whether a bound value is one the SQL page's link carries: text, a number, a boolean or NULL. */
function isBindable(value: unknown): value is string | number | boolean | null {
  return value === null || ['string', 'number', 'boolean'].includes(typeof value)
}

/**
 * What is going on with the text, in the editor's status bar: being read, being checked, and
 * what was found. The run says how it is going in the result pane.
 */
function editorState(text: {
  readonly empty: boolean
  readonly failed: boolean
  readonly analyzing: boolean
  readonly checking: boolean
  readonly problems: number
}) {
  if (text.empty) return ''
  if (text.failed) return 'The analysis failed.'
  if (text.analyzing) return 'Analyzing…'
  if (text.checking) return 'Checking…'
  if (text.problems === 0) return 'No problems'
  return `${text.problems} ${text.problems === 1 ? 'problem' : 'problems'}`
}

function copyButton(text: string, what: string) {
  return <CopyButton text={text} what={what} />
}

/**
 * The Django ORM page: a query typed as the application would write it, run against the
 * project's own models, its result beside the models it touches and the SQL it sends.
 */
export function ClientView({ initialQuery = '' }: { readonly initialQuery?: string }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const database = useDb().data ?? null
  const schema = useSchema().data?.schema ?? null
  const status = useClient().data ?? null
  const [query, setQuery] = useState(initialQuery)
  const [tab, setTab] = useState<'result' | 'sql'>('result')
  const [asJson, setAsJson] = useState(false)
  const [asSent, setAsSent] = useState(false)
  const [picked, setPicked] = useState<{ readonly start: number; readonly end: number } | null>(
    null,
  )
  const [editor, setEditor] = useState<MonacoEditor.IStandaloneCodeEditor | null>(null)
  const theme = useUiStore((s) => s.theme)

  const settled = useDebounced(query, ANALYZE_DEBOUNCE_MS)
  const analysis = useClientAnalysis(settled)
  const calls = analysis.data?.calls ?? []
  const [writes, setWrites] = useState<typeof calls | null>(null)
  const diagnostics = useMemo(() => analysis.data?.diagnostics ?? [], [analysis.data])
  // The server answers for the text — completion, hovers, the check — whenever the ORM is there.
  const available = status?.available === true
  const typeCheck = useTypeCheck(settled, available)
  const stale = settled !== query
  // What the reading refuses comes first: it stops the run, and the check against the models
  // comes underneath.
  const markers = useMemo(
    () => [
      ...diagnostics.map((diagnostic) => ({ ...diagnostic, severity: 'error' as const })),
      ...(stale ? [] : (typeCheck.data?.diagnostics ?? [])),
    ],
    [diagnostics, typeCheck.data, stale],
  )

  const run = usePostClientRun({
    mutation: {
      // A write through the client changes what the model pages show.
      onSuccess: () => queryClient.invalidateQueries({ queryKey: ['db', '/db/rows/:modelName'] }),
    },
  })
  const result = useMemo(() => (run.data === undefined ? null : sent(run.data)), [run.data])

  // The SQL tab shows what the call in the editor sends, kept up to date whichever tab is open:
  // what it sent, when it has run as it stands; otherwise what a read sends, from running the
  // settled text once it is read and checked without a problem. A write waits for Run and its
  // confirmation.
  const ran = result !== null && run.variables?.json.query === settled
  const checking = stale || analysis.isFetching || typeCheck.isFetching
  const hasWrite = calls.some((call) => call.write)
  const problems = markers.length > 0
  const sqlNote =
    status?.available === true
      ? calls.length === 0 && !problems
        ? 'Type a query to see the SQL it sends.'
        : problems
          ? 'Fix the problems to update the SQL: this is what the query last sent.'
          : hasWrite
            ? 'A write shows its SQL when it is run.'
            : null
      : 'The Django ORM is not available.'
  const preview = useClientPreview(settled, !ran && !checking && sqlNote === null)
  const state = editorState({
    empty: query.trim() === '',
    failed: analysis.isError,
    analyzing: stale || analysis.isFetching,
    checking: typeCheck.isFetching,
    problems: markers.length,
  })

  const touched = useMemo(
    () =>
      schema === null || settled.trim() === ''
        ? null
        : touchedHighlight(analysis.data?.touched ?? [], schema.models),
    [schema, settled, analysis.data],
  )

  // Writing the call brings its SQL into view, as it changes; running it brings the result.
  const edit = useCallback((value: string) => {
    setQuery(value)
    setTab('sql')
  }, [])

  const send = useCallback(() => {
    run.mutate({ json: { query } })
    setTab('result')
  }, [run, query])

  // A query handed over from the docs runs as it arrives, once, when it only reads and has no
  // problem: the example is there to be seen working. A write waits for Run, and for its
  // confirmation.
  const arrived = useRef(false)
  useEffect(() => {
    if (arrived.current || initialQuery.trim() === '' || status?.available !== true) return
    arrived.current = true
    const runWhenItOnlyReads = async () => {
      const checked = await readAnalysis(queryClient, initialQuery)
      if (checked === null || checked.diagnostics.length > 0) return
      if (checked.calls.some((call) => call.write)) return
      run.mutate({ json: { query: initialQuery } })
      setTab('result')
    }
    void runWhenItOnlyReads()
  }, [initialQuery, status?.available, queryClient, run])

  // A write is confirmed first; the text is read again on the spot so a just-typed `delete` is
  // not waved through on the strength of an analysis from before it was typed.
  const execute = useCallback(async () => {
    if (run.isPending || query.trim() === '' || status?.available !== true) return
    const checked = await readAnalysis(queryClient, query)
    const writing = checked?.calls.filter((call) => call.write) ?? []
    if (writing.length > 0) {
      setWrites(writing)
      return
    }
    send()
  }, [run.isPending, query, status, queryClient, send])

  const editorPane = (
    <div className="flex min-h-0 flex-col">
      <div className="min-h-0 flex-1">
        <ClientEditor
          value={query}
          onChange={edit}
          onRun={() => {
            void execute()
          }}
          onReady={setEditor}
          available={available}
          markers={markers}
          selection={picked}
        />
      </div>
      {state === '' ? null : (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-line bg-surface-2 px-4 py-1.5 text-code">
          {calls.length > 0 ? (
            <span className="heading mb-0">
              {analysis.data?.transaction === true
                ? 'atomic'
                : calls.length === 1
                  ? 'Call'
                  : 'Calls'}
            </span>
          ) : null}
          {calls.map((call) => (
            <span
              key={`${call.range.start}-${call.range.end}`}
              className={`pill ${call.write ? 'border-warn text-warn' : 'border-line bg-canvas text-muted'}`}
            >
              {call.model}.{call.operation}
              {call.write ? ' · write' : ''}
            </span>
          ))}
          <output aria-label="Editor status" className="ml-auto text-faint">
            {state}
          </output>
        </div>
      )}
      <DiagnosticsList diagnostics={markers} onPick={setPicked} />
    </div>
  )

  const viewsPane = (
    <ResultPane
      tab={tab}
      onTab={setTab}
      result={result}
      running={run.isPending}
      error={run.isError ? problemMessage(run.error) : null}
      asJson={asJson}
      onAsJson={setAsJson}
      sql={{
        data: ran ? result : preview.data === undefined ? null : sent(preview.data),
        error: ran || !preview.isError ? null : problemMessage(preview.error),
        note: ran ? null : sqlNote,
        stale: !ran && problems,
        updating: !ran && (checking || preview.isFetching),
      }}
      asSent={asSent}
      onAsSent={setAsSent}
      dialect={database?.dialect ?? null}
      copy={copyButton}
      theme={theme}
      empty="Run the query to see what it returns."
      // The SQL page opens the statement the way it is shown here, with the values it was bound with.
      onOpen={(statement) => {
        void navigate({
          to: '/sql',
          search: {
            sql: asSent ? statement.sql : (statement.formatted ?? statement.sql),
            params: statement.params.filter(isBindable),
          },
        })
      }}
    />
  )

  const schemaPane = (
    <div className="flex min-h-0 min-w-0 flex-col">
      <div className="flex items-center gap-3 border-b border-line bg-surface px-4 py-2 text-code text-muted">
        <span className="heading mb-0">Schema</span>
        <span className="truncate">
          {touched === null
            ? 'Every model; the ones a query touches light up as you type.'
            : `${touched.size} ${touched.size === 1 ? 'model' : 'models'} touched · the fields the query names are marked`}
        </span>
      </div>
      {schema === null ? null : schema.models.length === 0 ? (
        <div className="p-6 text-muted">No models in the schema.</div>
      ) : (
        <SchemaCanvas schema={schema} focus={null} touched={touched} compact />
      )}
    </div>
  )

  const workspace = (
    <div className="flex min-h-0 min-w-0 flex-col">
      <header className="flex flex-wrap items-center gap-3.5 border-b border-line bg-surface px-6 py-3">
        <h1 className="page-title">Django ORM</h1>
        <span className="min-w-0 text-lead [overflow-wrap:anywhere] text-muted">
          {query.split('\n').length} lines
          {status === null
            ? ' · loading the Django ORM…'
            : status.available
              ? ` · ${status.source ?? 'Django'} · ${database?.dialect ?? ''} ${database?.url ?? ''}`.trimEnd()
              : ' · Django ORM not available'}
        </span>
        <span className="ml-auto flex items-center gap-1.5 text-code text-faint">
          <Kbd>⌘/Ctrl</Kbd>
          <Kbd>Enter</Kbd>
          to run
        </span>
        <Tooltip>
          <Button
            variant="ghost"
            onPress={() => {
              void editor?.getAction('editor.action.formatDocument')?.run()
            }}
          >
            <LuWandSparkles size={15} />
            Format
          </Button>
          <Tooltip.Content>Format the query (Shift+Alt+F)</Tooltip.Content>
        </Tooltip>
        <Button
          variant="ghost"
          onPress={() => {
            copyText(query, 'Query')
          }}
        >
          <LuCopy size={15} />
          Copy
        </Button>
        <Button
          variant="primary"
          isDisabled={run.isPending || status?.available !== true}
          onPress={() => {
            void execute()
          }}
        >
          <LuPlay size={14} />
          Run
        </Button>
      </header>
      {status !== null && !status.available ? (
        <pre className="error-box m-4 whitespace-pre-wrap">{status.error}</pre>
      ) : null}
      <SplitPane
        direction="column"
        storageKey={EDITOR_KEY}
        defaultRatio={0.4}
        label="Resize the editor"
        first={editorPane}
        second={viewsPane}
      />
    </div>
  )

  return (
    <section className="flex min-h-0 flex-1 overflow-hidden">
      <SplitPane
        direction="row"
        storageKey={PANES_KEY}
        defaultRatio={0.58}
        min={0.3}
        max={0.8}
        label="Resize the schema"
        first={workspace}
        second={schemaPane}
      />
      <ConfirmDialog
        isOpen={writes !== null}
        title={`Run ${writes?.length === 1 ? 'a write' : `${writes?.length ?? 0} writes`}?`}
        detail={
          <div className="flex flex-col gap-2">
            <span>This changes the database through the Django ORM:</span>
            <ul className="m-0 list-disc pl-5 font-mono text-code">
              {(writes ?? []).map((call) => (
                <li key={`${call.range.start}-${call.range.end}`}>
                  {call.model}.{call.operation}
                </li>
              ))}
            </ul>
          </div>
        }
        confirmLabel="Run"
        isPending={run.isPending}
        onConfirm={() => {
          setWrites(null)
          send()
        }}
        onOpenChange={(open) => {
          if (!open) setWrites(null)
        }}
      />
    </section>
  )
}
