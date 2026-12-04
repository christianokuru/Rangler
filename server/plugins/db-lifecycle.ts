import type { H3Event } from 'h3'

/** Closes the request's database pool once the response is sent (see `useDb`). */
export default defineNitroPlugin((nitroApp) => {
  const close = (event: H3Event) => event.waitUntil(closeDb(event).catch(() => {}))
  nitroApp.hooks.hook('afterResponse', event => close(event))
  nitroApp.hooks.hook('error', (_error, { event }) => {
    if (event) close(event)
  })
})
