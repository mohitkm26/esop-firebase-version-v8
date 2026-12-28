import { appUrl, handler, HttpError, isEmail, normEmail, requireUser } from '@/lib/server/admin'
import { sendMail } from '@/lib/server/mail'
import { emailGrant, emailSignatory, loadGrant } from '@/lib/server/grants'

// No open relay: every request needs a signed-in admin and content comes from stored records.
export default handler(async req => {
  const me = await requireUser(req, ['superAdmin', 'companyAdmin', 'hrAdmin', 'editor'])
  const { type, grantId } = req.body || {}
  const companyId = me.role === 'superAdmin' && req.body?.companyId ? String(req.body.companyId) : me.companyId

  if (type === 'test') {
    const to = normEmail(req.body?.to)
    if (!isEmail(to)) throw new HttpError(400, 'Enter a valid email address.')
    await sendMail(to, 'Test email from ESOP Manager', '<p>Your email setup works.</p>')
    return { ok: true }
  }

  if (type === 'grant') {
    const { ref, grant, company } = await loadGrant(companyId, String(grantId))
    const now = new Date()
    const settled = ['accepted', 'active', 'exercised', 'rejected', 'cancelled', 'expired']
    if (settled.includes(grant.status)) throw new HttpError(409, `This grant is already ${grant.status}.`)
    const approved = grant.signatoryApprovalStatus === 'approved'
    if (company.requireSignatoryApproval && company.signatoryEmail && !approved) {
      await ref.update({ status: 'pending_signatory_approval', signatoryApprovalStatus: 'pending', signatoryApprovalEmail: company.signatoryEmail, updatedAt: now })
      await emailSignatory(companyId, String(grantId), appUrl(req))
      return { status: 'pending_signatory_approval' }
    }
    // The grant is visible in the portal even if the email fails; the error is reported.
    await ref.update({ status: 'issued', issuedAt: grant.issuedAt || now, updatedAt: now })
    await emailGrant(companyId, String(grantId), appUrl(req))
    return { status: 'issued' }
  }
  throw new HttpError(400, 'Unknown email type.')
})
