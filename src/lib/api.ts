import { auth } from './firebase'

// POST to our API with the signed-in user's token. Throws with the server's message on failure.
export async function apiPost<T = any>(path: string, body: Record<string, any> = {}): Promise<T> {
  const token = await auth?.currentUser?.getIdToken()
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`)
  return data as T
}
