import { adminAuth, adminDb, handler, normEmail, requireAuth } from '@/lib/server/admin'

// Returns the caller's profile. Profiles are only ever created on the server.
export default handler(async req => {
  const token = await requireAuth(req)
  const ref = adminDb().doc(`users/${token.uid}`)
  const snap = await ref.get()
  if (snap.exists) {
    const p = snap.data()!
    if (p.isActive === false) return { status: 'blocked' }
    await ref.update({ lastLoginAt: new Date().toISOString() })
    return { status: 'ok', profile: p }
  }
  // Platform owner bootstrap.
  const owners = (process.env.SUPER_ADMIN_EMAILS || '').split(',').map(normEmail).filter(Boolean)
  const email = normEmail(token.email)
  if (token.email_verified && owners.includes(email)) {
    const account = await adminAuth().getUser(token.uid)
    const profile = { uid: token.uid, email, name: account.displayName || email, photo: account.photoURL || '', role: 'superAdmin', isActive: true, companyId: 'PLATFORM', createdAt: new Date().toISOString() }
    await ref.set(profile)
    return { status: 'ok', profile }
  }
  return { status: 'needs_signup' }
})
