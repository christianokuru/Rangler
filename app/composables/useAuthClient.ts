/**
 * Better Auth client, loaded only on the pages that need it (sign-in, account, admin),
 * so catalogue pages don't ship it.
 */
let clientPromise: ReturnType<typeof build> | null = null

async function build() {
  const [{ createAuthClient }, { magicLinkClient, twoFactorClient, adminClient }] = await Promise.all([
    import('better-auth/vue'),
    import('better-auth/client/plugins'),
  ])
  return createAuthClient({
    basePath: '/api/auth',
    plugins: [magicLinkClient(), twoFactorClient(), adminClient()],
  })
}

export function useAuthClient() {
  clientPromise ??= build()
  return clientPromise
}
