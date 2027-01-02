/**
 * Small in-memory, recording fake Supabase client for the addon 2.1 helpers
 * (reserve runs and history exports, reserve award import, attendance
 * marks). Not a test file itself.
 *
 * Supports select, eq, in, is, gte, lte, lt, or, order, limit, range, single,
 * maybeSingle, insert, update, delete and plain await. Embeds are not resolved:
 * fixture rows carry them already, but one the schema does not have throws. Only the tables listed in the fixture
 * may be read; any other table throws, so a misspelled table fails the
 * test. failOn makes every query on a table resolve { data: null, error }.
 * insertError lets a table's inserts fail with a given error once.
 */

import { assertEmbedsExist } from './schema-embeds'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>
type Op = 'eq' | 'in' | 'is' | 'gte' | 'lte' | 'lt'

export interface QueryCall {
  table: string
  kind: 'select' | 'insert' | 'update' | 'delete'
  columns?: string
  filters: Array<{ col: string; op: Op; val: unknown }>
  /** PostgREST or() strings, each one of eq, lt and and(...) terms. */
  ors: string[]
  orders: Array<{ col: string; ascending: boolean }>
  limit?: number
  range?: [number, number]
  payload?: Row | Row[]
}

export interface FakeQueryDb {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  client: any
  tables: Record<string, Row[]>
  calls: QueryCall[]
}

function compare(a: unknown, b: unknown): number {
  if (a === b) return 0
  if (a === null || a === undefined) return -1
  if (b === null || b === undefined) return 1
  return String(a) < String(b) ? -1 : 1
}

/** Timestamps compare as instants, so '...Z' and '...+00:00' match like Postgres. */
function normalize(val: unknown): unknown {
  if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(val)) {
    const ms = Date.parse(val)
    if (!Number.isNaN(ms)) return new Date(ms).toISOString()
  }
  return val
}

function matches(row: Row, filters: QueryCall['filters']): boolean {
  return filters.every(({ col, op, val }) => {
    const cell = normalize(row[col])
    const v = normalize(val)
    switch (op) {
      case 'eq': return cell === v
      case 'in': return (val as unknown[]).map(normalize).includes(cell)
      // A column the row was inserted without is null, as in Postgres.
      case 'is': return (row[col] ?? null) === val
      case 'gte': return compare(cell, v) >= 0
      case 'lte': return compare(cell, v) <= 0
      case 'lt': return compare(cell, v) < 0
    }
  })
}

/** One or() term: col.eq.value, col.lt.value, or and(...) of those. Anything else throws. */
function matchesTerm(row: Row, term: string): boolean {
  const all = /^and\((.+)\)$/.exec(term)?.[1]
  if (all) return all.split(',').every(part => matchesTerm(row, part))
  const [, col, op, val] = /^(\w+)\.(eq|lt)\.(.+)$/.exec(term) ?? []
  if (!op) throw new Error(`fake client: unknown or() term ${term}`)
  return matches(row, [{ col, op: op as Op, val }])
}

function matchesOr(row: Row, filter: string): boolean {
  // Commas inside and(...) belong to that term.
  return filter.split(/,(?![^(]*\))/).some(term => matchesTerm(row, term))
}

export function makeFakeQueryDb(
  fixture: Record<string, Row[]>,
  options: { failOn?: string[]; insertError?: Record<string, { code?: string; message: string }> } = {},
): FakeQueryDb {
  const tables: Record<string, Row[]> = {}
  for (const [name, rows] of Object.entries(fixture)) tables[name] = rows.map(r => ({ ...r }))
  const calls: QueryCall[] = []
  const insertErrors = { ...(options.insertError ?? {}) }
  let nextId = 1

  function from(table: string) {
    if (!(table in tables)) throw new Error(`fake client: unknown table ${table}`)
    const call: QueryCall = { table, kind: 'select', filters: [], ors: [], orders: [] }
    calls.push(call)

    const run = (): { data: Row[] | null; error: { code?: string; message: string } | null } => {
      if (options.failOn?.includes(table)) return { data: null, error: { message: `${table} boom` } }
      if (call.kind === 'insert') {
        const failure = insertErrors[table]
        if (failure) {
          delete insertErrors[table]
          return { data: null, error: failure }
        }
        const rows = (Array.isArray(call.payload) ? call.payload : [call.payload as Row])
          .map(r => ({ id: r.id ?? `${table}-${nextId++}`, ...r }))
        tables[table].push(...rows)
        return { data: rows, error: null }
      }
      if (call.kind === 'update') {
        const hit = tables[table].filter(r => matches(r, call.filters))
        for (const r of hit) Object.assign(r, call.payload)
        return { data: hit, error: null }
      }
      if (call.kind === 'delete') {
        const hit = tables[table].filter(r => matches(r, call.filters))
        tables[table] = tables[table].filter(r => !hit.includes(r))
        return { data: hit, error: null }
      }
      let rows = tables[table].filter(r => matches(r, call.filters) && call.ors.every(or => matchesOr(r, or)))
      for (const { col, ascending } of [...call.orders].reverse()) {
        rows = [...rows].sort((a, b) => (ascending ? 1 : -1) * compare(a[col], b[col]))
      }
      if (call.range) rows = rows.slice(call.range[0], call.range[1] + 1)
      if (call.limit !== undefined) rows = rows.slice(0, call.limit)
      return { data: rows, error: null }
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const builder: any = {
      select: (columns?: string) => { assertEmbedsExist(table, columns); if (call.kind === 'select') call.columns = columns; return builder },
      insert: (payload: Row | Row[]) => { call.kind = 'insert'; call.payload = payload; return builder },
      update: (payload: Row) => { call.kind = 'update'; call.payload = payload; return builder },
      delete: () => { call.kind = 'delete'; return builder },
      eq: (col: string, val: unknown) => { call.filters.push({ col, op: 'eq', val }); return builder },
      in: (col: string, val: unknown) => { call.filters.push({ col, op: 'in', val }); return builder },
      is: (col: string, val: unknown) => { call.filters.push({ col, op: 'is', val }); return builder },
      gte: (col: string, val: unknown) => { call.filters.push({ col, op: 'gte', val }); return builder },
      lte: (col: string, val: unknown) => { call.filters.push({ col, op: 'lte', val }); return builder },
      lt: (col: string, val: unknown) => { call.filters.push({ col, op: 'lt', val }); return builder },
      or: (filter: string) => { call.ors.push(filter); return builder },
      order: (col: string, opts?: { ascending?: boolean }) => {
        call.orders.push({ col, ascending: opts?.ascending ?? true })
        return builder
      },
      limit: (n: number) => { call.limit = n; return builder },
      range: (start: number, end: number) => { call.range = [start, end]; return builder },
      single: () => {
        const { data, error } = run()
        if (error) return Promise.resolve({ data: null, error })
        if (!data || data.length !== 1) return Promise.resolve({ data: null, error: { message: 'not one row' } })
        return Promise.resolve({ data: data[0], error: null })
      },
      maybeSingle: () => {
        const { data, error } = run()
        return Promise.resolve({ data: error ? null : data?.[0] ?? null, error })
      },
      then: (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) => {
        try {
          return Promise.resolve(run()).then(resolve, reject)
        } catch (err) {
          return Promise.reject(err).then(resolve, reject)
        }
      },
    }
    return builder
  }

  return { client: { from }, tables, calls }
}
