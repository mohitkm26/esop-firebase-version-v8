import { adminDb, HttpError, normEmail } from './admin'
import { sendMail, sendTemplate } from './mail'

const fmtDate = (s: string) => s ? new Date(s).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'

export async function loadGrant(companyId: string, grantId: string) {
  if (!/^[\w-]+$/.test(companyId) || !/^[\w-]+$/.test(grantId)) throw new HttpError(400, 'Invalid request.')
  const ref = adminDb().doc(`companies/${companyId}/grants/${grantId}`)
  const [grant, company] = await Promise.all([ref.get(), adminDb().doc(`companies/${companyId}`).get()])
  if (!grant.exists) throw new HttpError(404, 'Grant not found.')
  return { ref, grant: grant.data()!, company: company.data() || {} }
}

// Emails the employee on every address on record and notes the result on the grant.
export async function emailGrant(companyId: string, grantId: string, appUrl: string) {
  const { ref, grant } = await loadGrant(companyId, grantId)
  const emp = (await adminDb().doc(`companies/${companyId}/employees/${grant.employeeId}`).get()).data() || {}
  const addresses = Array.from(new Set([emp.email || grant.employeeEmail, emp.personal_email].map(normEmail).filter(Boolean)))
  if (!addresses.length) throw new HttpError(400, 'This employee has no email address.')
  const errors: string[] = []
  for (const to of addresses) {
    try {
      await sendTemplate(companyId, 'grant_issued', to, {
        employeeName: emp.name || grant.employeeName, grantNumber: grant.grantNumber, grantDate: fmtDate(grant.grantDate),
        grantType: grant.grantType, totalOptions: Number(grant.totalOptions).toLocaleString('en-IN'),
        exercisePrice: `₹${grant.exercisePrice}`, acceptDeadline: fmtDate(grant.expiresAt), portalLink: `${appUrl}/employee-portal`,
      })
    } catch (e: any) { errors.push(`${to}: ${e.message}`) }
  }
  const sent = errors.length < addresses.length
  await ref.update({ emailStatus: sent ? 'sent' : 'failed', emailError: errors.join('; ') || null, emailAttemptAt: new Date().toISOString() })
  if (errors.length) throw new HttpError(502, errors.join('; '))
}

export async function emailSignatory(companyId: string, grantId: string, appUrl: string) {
  const { grant, company } = await loadGrant(companyId, grantId)
  const link = `${appUrl}/signatory-approval?companyId=${companyId}&grantId=${grantId}`
  await sendMail(company.signatoryEmail, `Signatory approval required: ${grant.grantNumber}`,
    `<p>A grant letter (${grant.grantNumber}) is waiting for your approval.</p><p><a href="${link}">Open the approval page</a></p><p>You will verify with a one-time code before it is released to the employee.</p>`)
}
