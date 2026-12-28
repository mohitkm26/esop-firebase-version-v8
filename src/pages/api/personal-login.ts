import { adminAuth, adminDb, handler, HttpError, normEmail } from '@/lib/server/admin'

const FAIL = 'Invalid Personal ID or password.'

// Sign in with Personal ID without revealing the linked email address to the browser.
export default handler(async req => {
  const id = String(req.body?.personalId || '').trim().toLowerCase()
  const password = String(req.body?.password || '')
  if (!id || !password) throw new HttpError(400, FAIL)
  const companies = await adminDb().collection('companies').select().get()
  for (const c of companies.docs) {
    const found = await c.ref.collection('employees').where('personal_id', '==', id).limit(1).get()
    if (found.empty) continue
    const emp = found.docs[0].data()
    for (const email of [emp.email, emp.personal_email].map(normEmail).filter(Boolean)) {
      const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${process.env.NEXT_PUBLIC_FIREBASE_API_KEY}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }),
      })
      if (r.ok) return { token: await adminAuth().createCustomToken((await r.json()).localId) }
    }
  }
  throw new HttpError(401, FAIL)
})
