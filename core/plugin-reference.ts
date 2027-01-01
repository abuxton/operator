import { z } from 'zod'
import { installedPackage, packageContents, packageOffer, packageRequest, packageStep, pluginManifest, sessionAnnotation, sessionDetail, sessionRecord, skillDef } from './contract'

type Json = z.core.JSONSchema.JSONSchema

const START = (name: string) => `<!-- fields: ${name} -->`
const END = '<!-- /fields -->'
const NOTE = '<!-- Written by `npm run docs:plugins` from core/contract/. Change that, not this part. -->'

const or = (parts: string[]) => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} or ${parts.at(-1)}`)
const nameOf = ({ $ref }: Json) => $ref?.split('/').at(-1)
const isNever = ({ not }: Json) => not !== undefined
const between = (least?: number, most?: number) => (least && most ? `${least} to ${most}` : least ? `at least ${least}` : most ? `at most ${most}` : '')

/** What may stand in a field, in words. */
function form(schema: Json): string {
  const name = nameOf(schema)
  if (name) return `[${name}](#${name.toLowerCase()})`
  const options = schema.anyOf ?? schema.oneOf
  if (options) return or((options as Json[]).map(form))
  if (schema.const !== undefined) return `\`${JSON.stringify(schema.const)}\``
  if (schema.enum) return or(schema.enum.map((each) => `\`${each}\``))
  // JSON Schema writes a choice between plain types like this.
  if (Array.isArray(schema.type)) return or((schema.type as Json['type'][]).map((type) => form({ type } as Json)))
  switch (schema.type) {
    case 'array': {
      const size = between(schema.minItems, schema.maxItems)
      return `list of ${form(schema.items as Json)}${size && ` (${size} of them)`}`
    }
    case 'object': return 'object'
    case 'boolean': return 'true or false'
    case 'null': return 'null'
    case 'integer': return 'whole number'
    case 'number': return 'number'
    case 'string': {
      if (schema.format === 'date-time') return 'time, in ISO 8601'
      if (schema.format === 'date') return 'date, as `YYYY-MM-DD`'
      if (schema.format === 'uri') return 'address, `https://` only'
      // A single character as the least says nothing that "needed" doesn't.
      const size = between(schema.minLength === 1 ? undefined : schema.minLength, schema.maxLength)
      return size ? `text, ${size} characters` : 'text'
    }
  }
  throw new Error(`core/plugin-reference.ts has no words for ${JSON.stringify(schema)}`)
}

interface Field { name: string; needed: boolean; form: string; about?: string }

/** The fields of an object, and of the objects in it that have no table of their own. */
function fieldsOf({ properties = {}, required = [] }: Json, before = ''): Field[] {
  return Object.entries(properties as Record<string, Json>).filter(([, schema]) => !isNever(schema)).flatMap(([key, schema]) => {
    const name = before + key
    const list = schema.type === 'array'
    const inner = list ? schema.items as Json : schema
    return [
      { name, needed: required.includes(key), form: form(schema), about: schema.description },
      ...(inner.type === 'object' ? fieldsOf(inner, `${name}${list ? '[]' : ''}.`) : []),
    ]
  })
}

/** Every schema with an id that these use, and its fields. */
export function tablesOf(schemas: z.ZodType[]): Map<string, Field[]> {
  const tables = new Map<string, Field[]>()
  for (const schema of schemas) {
    const top = z.toJSONSchema(schema, { io: 'input', reused: 'inline' })
    for (const [name, each] of Object.entries({ [schema.meta()?.id ?? '']: top, ...top.$defs })) {
      if (each.properties) tables.set(name, fieldsOf(each))
    }
  }
  return tables
}

/** Everything a plugin writes or gives back. */
export const pluginTables = () => tablesOf([pluginManifest, sessionRecord, sessionAnnotation, sessionDetail, skillDef, packageRequest, packageStep, packageOffer, packageContents, installedPackage])

/** The fields without a description, by name. */
export const undescribed = (tables: Map<string, Field[]>): string[] =>
  [...tables].flatMap(([table, fields]) => fields.filter(({ about }) => !about).map(({ name }) => `${table}.${name}`))

const cell = (text: string) => text.replaceAll('|', '\\|')
const tableText = (fields: Field[]) => [
  '| Field | Needed | What goes in it | What it is |',
  '|---|---|---|---|',
  ...fields.map(({ name, needed, form, about = '' }) => `| \`${name}\` | ${needed ? 'Yes' : ''} | ${cell(form)} | ${cell(about)} |`),
].join('\n')

/** The reference with each table between its marks written again. Throws when a table has no place, or a place has no table. */
export function withTables(source: string, tables: Map<string, Field[]>): string {
  const text = source.replaceAll('\r\n', '\n')
  const placed: string[] = []
  const result = text.replace(/<!-- fields: (.+?) -->[^]*?<!-- \/fields -->/g, (_, name: string) => {
    const fields = tables.get(name)
    if (!fields) throw new Error(`has a place for ${name}, which isn't in core/contract/`)
    placed.push(name)
    return `${START(name)}\n${NOTE}\n\n${tableText(fields)}\n\n${END}`
  })
  const missing = [...tables.keys()].filter((name) => !placed.includes(name))
  if (missing.length) throw new Error(`has no place for ${missing.join(', ')}. Add a heading with that name, and under it ${START(missing[0])} and ${END}`)
  return result
}
