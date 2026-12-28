import { adminDb, handler, HttpError, normEmail, requireAuth } from '@/lib/server/admin'

const clean = (v: any, max: number) => String(v || '').trim().slice(0, max)

// Free self-service sign-up: creates a company on the Basic plan with the caller as its admin.
export default handler(async req => {
  const token = await requireAuth(req)
  if (!token.email_verified) throw new HttpError(403, 'Please verify your email address first.')
  const companyName = clean(req.body?.companyName, 120)
  if (!companyName) throw new HttpError(400, 'Company name is required.')
  const email = normEmail(token.email)
  const db = adminDb()
  const userRef = db.doc(`users/${token.uid}`)
  await db.runTransaction(async tx => {
    const user = (await tx.get(userRef)).data()
    if (user && user.role !== 'companyAdmin') throw new HttpError(409, 'This account already belongs to a company.')
    const companyId = user?.companyId || token.uid
    const companyRef = db.doc(`companies/${companyId}`)
    const company = (await tx.get(companyRef)).data()
    if (company?.onboarded) throw new HttpError(409, 'This company is already set up.')
    const now = new Date().toISOString()
    tx.set(companyRef, {
      ...(company ? {} : { id: companyId, companyId, plan: 'basic', createdAt: now, currency: 'INR', grantExpiryDays: 30, vestingCliff: 12, vestingPeriod: 48, exerciseWindowDays: 90 }),
      name: companyName, companyName, address: clean(req.body?.address, 400), contactEmail: email, onboarded: true,
    }, { merge: true })
    if (!user) tx.set(userRef, { uid: token.uid, email, name: token.name || email, role: 'companyAdmin', companyId, isActive: true, createdAt: now })
  })
})
