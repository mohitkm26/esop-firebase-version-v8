import { createHmac, randomInt } from 'crypto'
import type { NextApiRequest } from 'next'
import { FieldValue } from 'firebase-admin/firestore'
import { adminDb, appUrl, audit, handler, HttpError, requireUser } from '@/lib/server/admin'
import { sendMail } from '@/lib/server/mail'
import { emailGrant, loadGrant } from '@/lib/server/grants'

const OPEN = ['issued', 'pending_acceptance']
const clean = (v: any) => String(v || '').trim().slice(0, 200)

const hash = (key: string, otp: string) => {
  if (!process.env.OTP_SECRET) throw new HttpError(500, 'Server is not configured: OTP_SECRET is missing.')
  return createHmac('sha256', process.env.OTP_SECRET).update(`${key}:${otp}`).digest('hex')
}

async function sendCode(key: string, to: string, what: string) {
  const ref = adminDb().doc(`otps/${key}`)
  const prev = (await ref.get()).data()
  if (prev && Date.now() - prev.sentAt < 60_000) throw new HttpError(429, 'Please wait a minute before asking for another code.')
  const otp = String(randomInt(0, 1_000_000)).padStart(6, '0')
  await ref.set({ hash: hash(key, otp), expires: Date.now() + 10 * 60_000, attempts: 0, sentAt: Date.now() })
  await sendMail(to, 'Your ESOP Manager verification code', `<p>Your code to ${what} is:</p><p style="font-size:30px;letter-spacing:6px"><strong>${otp}</strong></p><p>It expires in 10 minutes. Do not share it.</p>`)
}

async function checkCode(key: string, otp: string) {
  const ref = adminDb().doc(`otps/${key}`)
  const ok = await adminDb().runTransaction(async tx => {
    const d = (await tx.get(ref)).data()
    if (!d || d.expires < Date.now() || d.attempts >= 5) return false
    if (d.hash !== hash(key, otp)) { tx.update(ref, { attempts: d.attempts + 1 }); return false }
    tx.delete(ref)
    return true
  })
  if (!ok) throw new HttpError(400, 'Invalid or expired code.')
}

// Signatory approval: no login; the code proves control of the company's signatory mailbox.
async function signatory(req: NextApiRequest) {
  const { action, companyId, grantId, otp } = req.body
  const { ref, grant, company } = await loadGrant(String(companyId), String(grantId))
  const pending = grant.status === 'pending_signatory_approval'
  const email: string = company.signatoryEmail || ''
  if (action === 'info') return { grantNumber: grant.grantNumber, employeeName: grant.employeeName, maskedEmail: email.replace(/^(.).*(@.*)$/, '$1***$2'), pending }
  if (!pending || !email) throw new HttpError(409, 'This grant is not waiting for approval.')
  const key = `signatory_${companyId}_${grantId}`
  if (action === 'send') { await sendCode(key, email, `approve grant ${grant.grantNumber}`); return { sent: true } }
  await checkCode(key, String(otp))
  await ref.update({ status: 'issued', issuedAt: new Date(), signatoryApprovalStatus: 'approved', signatoryApprovedAt: new Date(), signatoryApprovedBy: email, signatoryApprovalMethod: 'otp_verified', updatedAt: new Date() })
  await audit(String(companyId), { uid: 'signatory', email }, 'grant_issued', 'grant', String(grantId))
  try { await emailGrant(String(companyId), String(grantId), appUrl(req)) }
  catch (e: any) { return { approved: true, emailError: e.message } }
  return { approved: true }
}

export default handler(async req => {
  if (req.body?.purpose === 'signatory') return signatory(req)

  const me = await requireUser(req)
  const { action, grantId, otp } = req.body || {}
  const { ref, grant } = await loadGrant(me.companyId, String(grantId))
  if (!me.employeeId || grant.employeeId !== me.employeeId) throw new HttpError(403, 'This grant is not yours.')
  if (!OPEN.includes(grant.status)) throw new HttpError(409, 'This grant is no longer open for a decision.')
  const key = `grant_${grantId}_${me.uid}`

  if (action === 'send') { await sendCode(key, me.email, `accept grant ${grant.grantNumber}`); return { sent: true } }

  if (action === 'reject') {
    await ref.update({ status: 'rejected', rejectedAt: new Date(), rejectedBy: me.email, rejectionReason: clean(req.body.reason) || null, updatedAt: new Date() })
    await audit(me.companyId, me, 'grant_rejected', 'grant', String(grantId))
    return { status: 'rejected' }
  }

  const n = req.body.nomination || {}
  const nomination = Object.fromEntries(['nomineeName', 'relationship', 'address', 'age', 'guardianName', 'guardianRelationship', 'guardianAddress'].map(k => [k, clean(n[k])]))
  const minor = Number(nomination.age) < 18
  const required = ['nomineeName', 'relationship', 'address', 'age', ...(minor ? ['guardianName', 'guardianRelationship', 'guardianAddress'] : [])]
  if (required.some(k => !nomination[k])) throw new HttpError(400, 'Please complete the nomination details.')
  if (!minor) Object.assign(nomination, { guardianName: '', guardianRelationship: '', guardianAddress: '' })

  await checkCode(key, String(otp))
  await ref.update({ status: 'accepted', acceptedAt: new Date(), acceptedBy: me.email, locked: true, acceptanceMethod: 'otp_verified', nomination, rejectedAt: FieldValue.delete(), updatedAt: new Date() })
  await audit(me.companyId, me, 'grant_accepted', 'grant', String(grantId), { method: 'otp_verified' })
  return { status: 'accepted', nomination }
})
