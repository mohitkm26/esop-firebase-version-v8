import type { NextApiRequest, NextApiResponse } from 'next'
import { cert, getApps, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { mergePlans } from '../plans'

function app() {
  if (getApps().length) return getApps()[0]!
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT
  if (!raw) throw new HttpError(500, 'Server is not configured: FIREBASE_SERVICE_ACCOUNT is missing.')
  return initializeApp({ credential: cert(JSON.parse(raw)) })
}
export const adminAuth = () => getAuth(app())
export const adminDb = () => getFirestore(app())

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

export const normEmail = (v: any) => String(v || '').trim().toLowerCase()
export const isEmail = (v: string) => /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/.test(v)

export function handler(fn: (req: NextApiRequest, res: NextApiResponse) => Promise<any>) {
  return async (req: NextApiRequest, res: NextApiResponse) => {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
    try {
      const out = await fn(req, res)
      res.status(200).json(out ?? { ok: true })
    } catch (e: any) {
      if (!(e instanceof HttpError)) console.error(e)
      res.status(e instanceof HttpError ? e.status : 500).json({ error: e instanceof HttpError ? e.message : 'Something went wrong. Check the server logs.' })
    }
  }
}

export async function requireAuth(req: NextApiRequest) {
  const token = (req.headers.authorization || '').replace(/^Bearer /, '')
  if (!token) throw new HttpError(401, 'Please sign in.')
  try { return await adminAuth().verifyIdToken(token, true) }
  catch { throw new HttpError(401, 'Your session has expired. Please sign in again.') }
}

export type ServerUser = { uid: string; email: string; role: string; companyId: string; employeeId?: string; name?: string }

export async function requireUser(req: NextApiRequest, roles?: string[]): Promise<ServerUser> {
  const token = await requireAuth(req)
  const snap = await adminDb().doc(`users/${token.uid}`).get()
  const data = snap.data()
  if (!data || data.isActive === false) throw new HttpError(403, 'Your account does not have access.')
  if (roles && !roles.includes(data.role)) throw new HttpError(403, 'You do not have permission to do this.')
  return { ...(data as any), uid: token.uid, email: normEmail(token.email) }
}

export const appUrl = (req: NextApiRequest) =>
  (process.env.NEXT_PUBLIC_APP_URL || `https://${req.headers.host}`).replace(/\/$/, '')

export async function planFor(company: any) {
  const snap = await adminDb().collection('platform_plans').get()
  const plans = mergePlans(snap.docs.map(d => ({ ...d.data(), id: d.id })))
  const expired = company?.planExpiry && new Date(company.planExpiry) < new Date()
  return plans.find(p => p.id === (expired ? 'basic' : company?.plan || 'basic')) || plans.find(p => p.id === 'basic')!
}

export async function audit(companyId: string, user: { uid: string; email: string }, action: string, entityType: string, entityId: string, after: any = {}) {
  const now = new Date()
  await adminDb().collection(`companies/${companyId}/auditLogs`).add({
    companyId, userId: user.uid, userEmail: user.email, action, entityType, entityId, after, timestamp: now, createdAt: now.toISOString(),
  })
}
