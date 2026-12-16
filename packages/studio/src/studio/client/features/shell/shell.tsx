import { Link, Outlet, useLocation } from '@tanstack/react-router'
import { SchemaErrorBanner, StudioShell } from 'er-studio-react'

import { useStudioEvents } from '../../hooks/events.js'
import { useSchema } from '../../hooks/index.js'
import { hasText } from '../../lib/text.js'
import { StudioPalette } from '../palette/palette.js'
import { Sidebar } from '../sidebar/sidebar.js'

// Whether the sidebar is folded away, as er-studio-react's shell remembers it.
const SIDEBAR_KEY = 'djangoer-studio:sidebar'

/**
 * The Studio frame around every page, on er-studio-react's shell: the sidebar (a drawer on a
 * narrow screen), the schema-error banner and the routed page.
 */
export function Shell() {
  useStudioEvents()
  const snapshot = useSchema().data ?? null
  const schema = snapshot?.schema ?? null
  const pathname = useLocation({ select: (location) => location.pathname })
  const firstError = snapshot?.diagnostics.find((diagnostic) => diagnostic.severity === 'error')
  return (
    <>
      <StudioShell
        storageKey={SIDEBAR_KEY}
        bar={<strong className="truncate text-lead">Djangoer Studio</strong>}
        // oxlint-disable-next-line react/no-unstable-nested-components -- StudioShell takes its sidebar as a function of `hide`, not as a component
        sidebar={({ hide }) => (
          <Sidebar schema={schema} schemaPath={snapshot?.files[0]?.path ?? null} onHide={hide} />
        )}
      >
        <main className="flex min-h-0 min-w-0 flex-col overflow-hidden">
          {hasText(snapshot?.error) && schema !== null && pathname !== '/source' ? (
            <SchemaErrorBanner
              error={snapshot.error}
              diagnostics={snapshot.diagnostics}
              note="Showing the last valid version."
              action={
                <Link
                  className="shrink-0 underline"
                  to="/source"
                  search={
                    firstError
                      ? {
                          file: firstError.path,
                          line: firstError.range.start.line + 1,
                        }
                      : {}
                  }
                >
                  See it in the source
                </Link>
              }
            />
          ) : null}
          <Outlet />
        </main>
      </StudioShell>
      <StudioPalette schema={schema} />
    </>
  )
}
