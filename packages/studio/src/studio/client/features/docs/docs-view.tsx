import { useLocation } from '@tanstack/react-router'
import { DocsToc, DocsTypes } from 'er-studio-react'
import type { Docs } from 'er-studio-react'
import { useEffect } from 'react'

import { Models } from './models.js'

/**
 * The generated documentation: a table of contents, the models with their Django ORM operations,
 * then the types they take and return. The contents and the types are er-studio-react's; the
 * models are Studio's own, for the Python of each example and the way to run it.
 */
export function DocsView({ docs }: { readonly docs: Docs }) {
  const hash = useLocation({ select: (location) => location.hash })

  // The docs arrive after the page, so a hash in the opening URL (or one the router restored)
  // has nothing to scroll to until the sections exist; the browser only scrolls on a click.
  useEffect(() => {
    if (hash === '' || docs.models.length === 0) return
    document.querySelector(`#${CSS.escape(decodeURIComponent(hash))}`)?.scrollIntoView()
  }, [hash, docs])

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden">
      <DocsToc docs={docs} />
      <article className="min-h-0 flex-1 overflow-y-auto">
        <Models docs={docs} />
        <DocsTypes docs={docs} />
      </article>
    </div>
  )
}
