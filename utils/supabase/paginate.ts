/**
 * Upper bound on the ids one `.in()` filter carries.
 *
 * PostgREST puts every id of an `.in()` filter in the request URL, so a few
 * hundred UUIDs (about 19 KB at 500) can overrun the URL limit at the gateway
 * and fail the whole read. Callers slice their id lists into chunks of this
 * size and read each chunk, paginated, in turn. One constant for the master
 * sheet visibility route, the Set your 5 send and the award reference checks
 * (WR-05, Phase 4 review).
 */
export const IN_FILTER_CHUNK_SIZE = 100

/** Split an id list into the pieces one `.in()` filter can carry. */
export function chunkIds(ids: readonly string[]): string[][] {
  const chunks: string[][] = []
  for (let i = 0; i < ids.length; i += IN_FILTER_CHUNK_SIZE) {
    chunks.push(ids.slice(i, i + IN_FILTER_CHUNK_SIZE))
  }
  return chunks
}

/**
 * Iterate a Supabase select query past the server-side 1000-row cap.
 *
 * Supabase enforces a hard 1000-row response cap by default that `.limit(N)`
 * does NOT override — only configuring `db_settings.max_rows` server-side
 * does. Any query that can return more than 1000 rows must paginate via
 * `.range()`, or rows silently disappear. This helper paginates in
 * 1000-row pages until exhausted.
 *
 * **You MUST include a deterministic `.order(...)` in the builder.** Without
 * it, Postgres returns rows in arbitrary order, and successive `.range()`
 * calls can skip rows and/or return duplicates — leading to silently wrong
 * results. `.order('id')` on the primary key is a safe default.
 *
 * Usage:
 * ```ts
 * const rows = await paginatedSelect<RowShape>((start, end) =>
 *   supabase
 *     .from('table')
 *     .select('cols')
 *     .eq('guild_id', id)
 *     .order('id', { ascending: true })  // required for stable pagination
 *     .range(start, end)
 * )
 * ```
 */
export async function paginatedSelect<T>(
  buildQuery: (rangeStart: number, rangeEnd: number) => PromiseLike<{ data: T[] | null }>,
  pageSize = 1000,
): Promise<T[]> {
  const out: T[] = []
  for (let start = 0; ; start += pageSize) {
    const { data } = await buildQuery(start, start + pageSize - 1)
    if (!data || data.length === 0) break
    out.push(...data)
    if (data.length < pageSize) break
  }
  return out
}

/**
 * Read every page of a query, checking the error on each page.
 *
 * Unlike `paginatedSelect`, which ignores errors and stops quietly, this
 * throws `Failed to read ${label}: ${message}` on any page's error so a route's
 * catch can answer 500 instead of an undercounted list that looks complete.
 * Pages of `pageSize`, stopping as soon as a page comes back short; a page of
 * exactly `pageSize` rows requests one more page.
 *
 * The caller MUST order by a unique column (or a column list ending in one),
 * or successive `.range()` calls can skip or repeat rows.
 */
export async function selectAllPagesOrThrow<T>(
  label: string,
  fetchPage: (start: number, end: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  pageSize = 1000,
): Promise<T[]> {
  const all: T[] = []
  for (let start = 0; ; start += pageSize) {
    const { data, error } = await fetchPage(start, start + pageSize - 1)
    if (error) {
      throw new Error(`Failed to read ${label}: ${error.message}`)
    }
    const rows = data ?? []
    all.push(...rows)
    if (rows.length < pageSize) return all
  }
}
