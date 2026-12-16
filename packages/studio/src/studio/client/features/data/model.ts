import type { DataField, FieldInput } from 'er-data-react'

import type { ApiSchema } from '../schema/canvas-schema.js'

type Field = ApiSchema['models'][number]['fields'][number]

// Django's field classes whose column holds a whole number.
const INTEGER_FIELDS = new Set([
  'AutoField',
  'BigAutoField',
  'SmallAutoField',
  'IntegerField',
  'BigIntegerField',
  'SmallIntegerField',
  'PositiveIntegerField',
  'PositiveBigIntegerField',
  'PositiveSmallIntegerField',
])

// The keys the database numbers itself.
const AUTO_FIELDS = new Set(['AutoField', 'BigAutoField', 'SmallAutoField'])

const BOOLEAN_FIELDS = new Set(['BooleanField', 'NullBooleanField'])

/**
 * How a column is typed in. A DecimalField stays text: its digits are exact, and a JSON number is
 * not. So does the column of a relation: it holds the key of the other model, whatever that key
 * is. The server has the last word either way: it puts every value through the field's own
 * `to_python`.
 */
export function inputOf(field: Pick<Field, 'kind' | 'type' | 'isList'>): FieldInput {
  if (field.isList) return 'text'
  if (field.kind === 'enum') return 'enum'
  if (BOOLEAN_FIELDS.has(field.type)) return 'boolean'
  if (INTEGER_FIELDS.has(field.type)) return 'integer'
  return field.type === 'FloatField' ? 'number' : 'text'
}

/**
 * The columns of a model as er-data-react's grid edits them: typed in by their Django field, the
 * columns the database tells a row apart by marked as the key, and a column with a default (or one
 * the database fills in) left out of an insert when it is left blank.
 *
 * @param model - the model, as the schema describes it
 * @param enums - the schema's enums, for the values an enum column stores
 * @param rowKey - the columns the rows are told apart by
 * @returns a field per column; a relation's object field is no column
 */
export function dataFields(
  model: Pick<ApiSchema['models'][number], 'fields'>,
  enums: ApiSchema['enums'],
  rowKey: readonly string[],
): readonly DataField[] {
  const key = new Set(rowKey)
  const options = new Map(
    enums.map((value) => [value.name, value.values.map((item) => item.dbName ?? item.name)]),
  )
  return model.fields
    .filter((field) => field.kind !== 'object')
    .map((field): DataField => {
      const input = inputOf(field)
      return {
        name: field.name,
        input,
        isRequired: field.isRequired,
        isId: key.has(field.name),
        isGenerated:
          field.default !== null ||
          field.dbDefault !== null ||
          field.generated !== null ||
          AUTO_FIELDS.has(field.type),
        isForeignKey: field.isForeignKey,
        documentation: field.documentation,
        // The values an enum column stores; no other column has any to offer.
        options: input === 'enum' ? (options.get(field.type) ?? []) : [],
      }
    })
}
