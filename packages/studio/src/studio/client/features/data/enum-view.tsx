import { buttonVariants } from '@heroui/react'
import { Link } from '@tanstack/react-router'
import { CopyButton, enumUses, EnumView as EnumPage } from 'er-studio-react'
import { LuFileText } from 'react-icons/lu'

import { studioLink } from '../../components/studio-link.js'
import type { ApiSchema } from '../schema/canvas-schema.js'

function copyButton(text: string, what: string) {
  return <CopyButton text={text} what={what} />
}

/** An enum's page, on er-studio-react's: its values, the fields that hold it, and the way to its source. */
export function EnumView({
  schema,
  value,
}: {
  readonly schema: Pick<ApiSchema, 'models'>
  readonly value: ApiSchema['enums'][number]
}) {
  return (
    <EnumPage
      value={value}
      uses={enumUses(schema.models, value.name)}
      link={studioLink}
      copy={copyButton}
      action={
        <Link
          className={buttonVariants({ variant: 'ghost' })}
          to="/source"
          search={{ focus: value.name }}
        >
          <LuFileText size={15} />
          models.py
        </Link>
      }
    />
  )
}
