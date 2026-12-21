/**
 * Checks the embeds in a PostgREST select against the generated schema
 * types, for the fake Supabase clients. Not a test file itself.
 *
 * PostgREST answers an error when a select embeds a table with no foreign
 * key to or from the queried one. A fake that ignores this lets a query pass
 * its tests and fail on the live database, as loot_history -> characters did
 * (loot_history.character_id has no foreign key).
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

interface Relation { to: string; key: string }

let relations: Map<string, Relation[]> | null = null

function load(): Map<string, Relation[]> {
  if (relations) return relations
  relations = new Map()
  const source = readFileSync(resolve(process.cwd(), 'lib/database.types.ts'), 'utf8')
  let table: string | null = null
  let key = ''
  for (const line of source.split(/\r?\n/)) {
    const start = line.match(/^ {6}(\w+): \{$/)
    if (start) {
      table = start[1]
      if (!relations.has(table)) relations.set(table, [])
      continue
    }
    key = line.match(/foreignKeyName: "(\w+)"/)?.[1] ?? key
    const to = line.match(/referencedRelation: "(\w+)"/)?.[1]
    if (table && to) relations.get(table)!.push({ to, key })
  }
  return relations
}

/** The embeds directly in a select list: name, optional !hint, and what is selected inside. */
function embedsIn(columns: string): Array<{ name: string; hint?: string; inner: string }> {
  const found: Array<{ name: string; hint?: string; inner: string }> = []
  let i = 0
  while (i < columns.length) {
    const open = columns.indexOf('(', i)
    if (open < 0) break
    let depth = 1
    let end = open + 1
    while (end < columns.length && depth > 0) {
      if (columns[end] === '(') depth++
      if (columns[end] === ')') depth--
      end++
    }
    const head = columns.slice(i, open).split(',').pop()!.trim().split(':').pop()!.trim()
    const [name, ...hints] = head.split('!')
    found.push({ name, hint: hints.find(h => h !== 'inner' && h !== 'left'), inner: columns.slice(open + 1, end - 1) })
    i = end
  }
  return found
}

/** Throws when the select embeds something the schema does not link to the table. */
export function assertEmbedsExist(table: string, columns: string | undefined): void {
  if (!columns) return
  const all = load()
  if (!all.has(table)) throw new Error(`schema check: no table ${table} in lib/database.types.ts`)
  for (const { name, hint, inner } of embedsIn(columns)) {
    const links = [
      ...all.get(table)!.filter(r => r.to === name),
      ...(all.get(name) ?? []).filter(r => r.to === table),
    ]
    if (links.length === 0 || (hint && !links.some(r => r.key === hint || r.key.includes(hint)))) {
      throw new Error(`schema check: ${table} has no foreign key to embed ${name}`)
    }
    assertEmbedsExist(name, inner)
  }
}
