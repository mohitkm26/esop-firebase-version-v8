import { adminDb, appUrl, audit, handler, HttpError, normEmail, planFor, requireUser } from '@/lib/server/admin'
import { inviteUser } from '@/lib/server/accounts'

const USER_ROLES = ['companyAdmin', 'financeAdmin', 'hrAdmin', 'editor', 'employee', 'auditor']

export default handler(async req => {
  const me = await requireUser(req, ['superAdmin', 'companyAdmin', 'hrAdmin', 'editor'])
  const { employeeId, companyId: requested } = req.body || {}
  const companyId = me.role === 'superAdmin' && requested ? String(requested) : me.companyId
  const db = adminDb()
  const company = (await db.doc(`companies/${companyId}`).get()).data()
  if (!company) throw new HttpError(400, 'Choose a company first.')
  const base = { companyId, appUrl: appUrl(req), invitedBy: me.uid }

  if (employeeId) {
    if (!/^[\w-]+$/.test(employeeId)) throw new HttpError(400, 'Invalid request.')
    const emp = (await db.doc(`companies/${companyId}/employees/${employeeId}`).get()).data()
    if (!emp) throw new HttpError(404, 'Employee not found.')
    const limit = (await planFor(company)).employeeLimit
    if (limit) {
      const count = (await db.collection(`companies/${companyId}/employees`).count().get()).data().count
      if (count > limit) throw new HttpError(403, `Your plan allows ${limit} employees. Please upgrade.`)
    }
    // Work and personal address each get their own login to the same employee record.
    const emails = Array.from(new Set([emp.email, emp.personal_email].map(normEmail).filter(Boolean)))
    const results: { email: string; error?: string }[] = []
    for (const email of emails) {
      try { await inviteUser({ ...base, email, name: emp.name, role: 'employee', employeeId }); results.push({ email }) }
      catch (e: any) { results.push({ email, error: e.message }) }
    }
    await audit(companyId, me, 'employee_invite_sent', 'employee', employeeId, { results })
    const failed = results.filter(r => r.error)
    if (failed.length) throw new HttpError(502, failed.map(f => `${f.email}: ${f.error}`).join('; '))
    return { results }
  }

  if (!['superAdmin', 'companyAdmin'].includes(me.role)) throw new HttpError(403, 'Only company admins can invite users.')
  const email = normEmail(req.body?.email)
  const role = String(req.body?.role)
  if (!USER_ROLES.includes(role)) throw new HttpError(400, 'Invalid role.')
  await inviteUser({ ...base, email, name: email.split('@')[0], role })
  await audit(companyId, me, 'user_invited', 'user', email, { email, role })
  return { email }
})
