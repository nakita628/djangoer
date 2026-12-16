// The Django ORM editor's language: the query coloured by its own grammar, and completed,
// explained and checked by the server through the Studio API, which reads the text with Python's
// `ast` against the project's own models.
import { editor, languages, MarkerSeverity } from 'monaco-editor/editor/editor.api.js'

import { completionProvider } from './complete-provider.js'
import { toRange } from './editor-state.js'
import { formattingProvider } from './format-provider.js'
import { hoverProvider } from './hover-provider.js'
import { QUERY_LANGUAGE_CONFIGURATION, QUERY_LANGUAGE_ID, QUERY_MONARCH } from './query-monarch.js'
import { signatureHelpProvider } from './signature-provider.js'

const MARKER_OWNER = 'djangoer-client'

export type ClientMarker = {
  readonly message: string
  readonly severity: 'error' | 'warning' | 'info'
  readonly range: { readonly start: number; readonly end: number }
}

const SEVERITIES = {
  error: MarkerSeverity.Error,
  warning: MarkerSeverity.Warning,
  info: MarkerSeverity.Info,
} as const

/** Puts the problems on the model as squiggles: what the reading found, and what the check found. */
export function applyClientMarkers(model: editor.ITextModel, markers: readonly ClientMarker[]) {
  const length = model.getValueLength()
  editor.setModelMarkers(
    model,
    MARKER_OWNER,
    markers.map((marker) => {
      const start = Math.max(0, Math.min(marker.range.start, length))
      // An empty range (the text ends too soon) still marks the character before it.
      const end = Math.max(start, Math.min(marker.range.end, length))
      const range = toRange(
        model,
        end > start ? { start, end } : { start: Math.max(0, start - 1), end: Math.max(start, 1) },
      )
      return {
        message: marker.message,
        severity: SEVERITIES[marker.severity],
        startLineNumber: range.startLineNumber,
        startColumn: range.startColumn,
        endLineNumber: range.endLineNumber,
        endColumn: range.endColumn,
      }
    }),
  )
}

// oxlint-disable-next-line custom/require-as-const -- the one piece of state of the module: whether its setup has run
const state = { ready: false }

/** Registers the language and the providers of the Django ORM editor; safe to call repeatedly. */
export function setupClientEditor() {
  if (state.ready) return
  // oxlint-disable-next-line custom/no-property-assignment -- a flag of the module: the setup runs once
  state.ready = true
  languages.register({ id: QUERY_LANGUAGE_ID })
  languages.setMonarchTokensProvider(QUERY_LANGUAGE_ID, QUERY_MONARCH)
  languages.setLanguageConfiguration(QUERY_LANGUAGE_ID, QUERY_LANGUAGE_CONFIGURATION)
  languages.registerCompletionItemProvider(QUERY_LANGUAGE_ID, completionProvider())
  languages.registerHoverProvider(QUERY_LANGUAGE_ID, hoverProvider())
  languages.registerSignatureHelpProvider(QUERY_LANGUAGE_ID, signatureHelpProvider())
  languages.registerDocumentFormattingEditProvider(QUERY_LANGUAGE_ID, formattingProvider())
}
