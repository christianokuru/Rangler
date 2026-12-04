/**
 * Catalogue caching. Pages and catalogue API responses are cached (SWR) in Nitro's cache storage,
 * which is Workers KV in production. After an admin change we drop every cached route and handler entry:
 * the catalogue is small, so a full purge is simpler and safer than tracking individual keys.
 */
export async function purgeCatalogueCache(): Promise<number> {
  const storage = useStorage('cache')
  let removed = 0
  for (const prefix of ['nitro:routes', 'nitro:handlers']) {
    const keys = await storage.getKeys(prefix)
    await Promise.all(keys.map(key => storage.removeItem(key)))
    removed += keys.length
  }
  return removed
}
