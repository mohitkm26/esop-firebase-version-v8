import { adminDb, appUrl, handler, HttpError, isEmail, normEmail, requireUser } from '@/lib/server/admin'
import { inviteUser } from '@/lib/server/accounts'

// Platform owner: add a client company and invite its first admin.
export default handler(async req => {
  const me = await requireUser(req, ['superAdmin'])
  const companyName = String(req.body?.companyName || '').trim()
  const adminEmail = normEmail(req.body?.adminEmail)
  const adminName = String(req.body?.adminName || '').trim() || adminEmail
  if (!companyName || !isEmail(adminEmail)) throw new HttpError(400, 'Company name and a valid admin email are required.')
  const ref = adminDb().collection('companies').doc()
  const now = new Date().toISOString()
  await ref.set({ id: ref.id, companyId: ref.id, name: companyName, companyName, contactEmail: adminEmail, plan: String(req.body?.plan || 'basic'), onboarded: true, createdAt: now, currency: 'INR', grantExpiryDays: 30, vestingCliff: 12, vestingPeriod: 48, exerciseWindowDays: 90 })
  try {
    await inviteUser({ companyId: ref.id, email: adminEmail, name: adminName, role: 'companyAdmin', appUrl: appUrl(req), invitedBy: me.uid })
  } catch (e: any) {
    // Keep the company only if the admin login was actually created.
    const users = await adminDb().collection('users').where('companyId', '==', ref.id).limit(1).get()
    if (users.empty) await ref.delete()
    throw e
  }
  return { companyId: ref.id }
})
