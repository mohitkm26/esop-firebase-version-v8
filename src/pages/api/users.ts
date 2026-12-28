import { adminAuth, adminDb, appUrl, audit, handler, HttpError, requireUser } from '@/lib/server/admin'
import { inviteUser } from '@/lib/server/accounts'

const ROLES = ['companyAdmin', 'financeAdmin', 'hrAdmin', 'editor', 'employee', 'auditor']

export default handler(async req => {
  const me = await requireUser(req, ['superAdmin', 'companyAdmin'])
  const { uid, action, role } = req.body || {}
  if (!/^[\w-]+$/.test(uid || '')) throw new HttpError(400, 'Invalid request.')
  if (uid === me.uid) throw new HttpError(400, 'You cannot change your own access.')
  const ref = adminDb().doc(`users/${uid}`)
  const target = (await ref.get()).data()
  if (!target || (me.role !== 'superAdmin' && (target.companyId !== me.companyId || target.role === 'superAdmin'))) throw new HttpError(404, 'User not found.')

  if (action === 'role') {
    if (!ROLES.includes(role)) throw new HttpError(400, 'Invalid role.')
    await ref.update({ role })
  } else if (action === 'block' || action === 'unblock') {
    const isActive = action === 'unblock'
    await ref.update({ isActive })
    await adminAuth().updateUser(uid, { disabled: !isActive }).catch(() => {})
    if (!isActive) await adminAuth().revokeRefreshTokens(uid).catch(() => {})
  } else if (action === 'delete') {
    await ref.delete()
    await adminAuth().deleteUser(uid).catch(() => {})
  } else if (action === 'resend') {
    await inviteUser({ companyId: target.companyId, email: target.email, name: target.name, role: target.role, employeeId: target.employeeId, appUrl: appUrl(req), invitedBy: me.uid })
  } else throw new HttpError(400, 'Unknown action.')
  await audit(target.companyId, me, `user_${action}`, 'user', uid, { email: target.email, role })
})
