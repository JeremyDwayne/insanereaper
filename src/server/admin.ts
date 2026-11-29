import { createServerFn } from '@tanstack/react-start'
import { setResponseStatus } from '@tanstack/react-start/server'
import { adminData } from '#/admin/data.ts'
import { currentUser } from '#/auth/user.server.ts'
import { db } from '#/db/client.ts'

/** Everything the admin page shows (see adminData), or null with a 404 for anyone who is not an admin. */
export const getAdmin = createServerFn().handler(async () => {
  if (!(await currentUser())?.isAdmin) {
    setResponseStatus(404)
    return null
  }
  return adminData(db, Date.now())
})
