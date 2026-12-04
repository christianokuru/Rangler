/** Who is signed in (or null). Never errors, so guest pages don't log 401s. */
export default defineApiHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const sessionUser = await getSessionUser(event)
  return sessionUser ? { name: sessionUser.name, email: sessionUser.email, role: sessionUser.role } : null
})
