import { randomBytes } from 'crypto'
import { adminAuth, adminDb, HttpError, isEmail } from './admin'
import { sendTemplate } from './mail'

export type InviteInput = { companyId: string; email: string; role: string; name: string; employeeId?: string; appUrl: string; invitedBy: string }

// Creates (or reuses) the login and profile, then emails a set-password link.
export async function inviteUser(i: InviteInput) {
  if (!isEmail(i.email)) throw new HttpError(400, `"${i.email}" is not a valid email address.`)
  const auth = adminAuth()
  let account = await auth.getUserByEmail(i.email).catch(() => null)
  let existing = account ? (await adminDb().doc(`users/${account.uid}`).get()).data() : undefined

  if (existing && existing.companyId !== i.companyId) throw new HttpError(409, `${i.email} already belongs to another account. Use a different email.`)
  // Someone may have registered this address without ever proving they own it: start clean.
  if (account && !existing && !account.emailVerified) { await auth.deleteUser(account.uid); account = null }
  if (!account) account = await auth.createUser({ email: i.email, emailVerified: true, password: randomBytes(24).toString('base64url'), displayName: i.name })

  const now = new Date().toISOString()
  await adminDb().doc(`users/${account.uid}`).set({
    uid: account.uid, email: i.email, name: existing?.name || i.name,
    // Linking an employee record must not downgrade an existing admin.
    role: existing?.role || i.role, companyId: i.companyId, isActive: existing?.isActive ?? true,
    ...(i.employeeId ? { employeeId: i.employeeId } : {}),
    invitedBy: i.invitedBy, invitedAt: now, createdAt: existing?.createdAt || now,
  }, { merge: true })

  const link = await auth.generatePasswordResetLink(i.email)
  await sendTemplate(i.companyId, i.role === 'employee' ? 'employee_invite' : 'user_invite', i.email, {
    employeeName: i.name, role: i.role, loginLink: link, portalLink: `${i.appUrl}/login`,
  })
}
