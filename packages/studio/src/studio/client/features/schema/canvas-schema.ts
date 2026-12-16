import type { CanvasSchema } from 'er-chart-react'
import type { InferResponseType } from 'hono/client'

import type { client } from '../../api/index.js'

/** The schema as `GET /schema` answers it: Django's models, with everything the pages read. */
export type ApiSchema = NonNullable<InferResponseType<typeof client.schema.$get, 200>['schema']>

/**
 * An index as a card lists it; null for one of another kind (PostgreSQL's exclusion constraint),
 * which is the docs'.
 */
function cardIndex(index: ApiSchema['models'][number]['indexes'][number]) {
  const { type, fields, name } = index
  return type === 'exclusion' ? null : { type, fields, name }
}

/**
 * A referential action as the canvas captions it: Django's `SET_NULL` is read as `SetNull`, which
 * er-chart writes "set null".
 *
 * @example
 * actionOf('DO_NOTHING') // => 'DoNothing'
 */
export function actionOf(action: string | null) {
  return action === null
    ? null
    : action
        .split('_')
        .map((word) => `${word.charAt(0)}${word.slice(1).toLowerCase()}`)
        .join('')
}

/**
 * Where a relation came from, as the canvas draws it. Dashed (`annotated`) is "nothing in the
 * database enforces this": a generic relation, a ForeignKey with `db_constraint=False`, a
 * ForeignObject. A many-to-many without `through` is a kind of its own.
 */
export function originOf(relation: {
  readonly origin: ApiSchema['relations'][number]['origin']
  readonly constrained: boolean
}) {
  if (relation.origin === 'implicit-many-to-many') return relation.origin
  return relation.origin === 'inferred' && relation.constrained ? 'inferred' : 'annotated'
}

/**
 * The schema as er-chart-react's canvas draws it, which is what `djangoer er -o er.svg` draws
 * too (`domain/chart.py`).
 */
export function canvasSchema(schema: Pick<ApiSchema, 'models' | 'relations' | 'enums'>) {
  return {
    models: schema.models.map((model) => ({
      name: model.name,
      dbName: model.dbName,
      documentation: model.documentation,
      primaryKey: model.primaryKey,
      fields: model.fields,
      indexes: model.indexes.map(cardIndex).filter((index) => index !== null),
    })),
    relations: schema.relations.map((relation) => ({
      id: relation.id,
      name: relation.name,
      origin: originOf(relation),
      from: relation.from,
      to: relation.to,
      onDelete: actionOf(relation.onDelete),
      onUpdate: actionOf(relation.onUpdate),
    })),
    enums: schema.enums,
  } satisfies CanvasSchema
}
