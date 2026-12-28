import { useEffect, useState } from 'react'
import { useRouter } from 'next/router'
import { collection, getDocs, query, where } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { useAuth } from '@/lib/auth-context'
import { usePlan } from '@/lib/plan-context'
import Layout from '@/components/layout/Layout'
import { apiPost } from '@/lib/api'
import { ASSIGNABLE_ROLES, canAdmin, ROLE_LABELS, Role } from '@/lib/roles'
import { fmtDate } from '@/lib/utils'

export default function Users() {
  const { user, profile, loading } = useAuth()
  const { companyId } = usePlan()
  const router = useRouter()
  const [users, setUsers] = useState<any[]>([])
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Role>('employee')
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  async function load() {
    if (!companyId || !canAdmin(profile?.role)) return
    const snap = await getDocs(query(collection(db, 'users'), where('companyId', '==', companyId)))
    setUsers(snap.docs.map(d => ({ id: d.id, ...d.data() })))
  }

  useEffect(() => { if (!loading && !user) router.push('/login') }, [user, loading])
  useEffect(() => { load().catch(e => setErr(e.message)) }, [companyId, profile])

  async function run(key: string, fn: () => Promise<any>, done: string) {
    setBusy(key); setErr(''); setMsg('')
    try { await fn(); setMsg(done) } catch (e: any) { setErr(e.message) }
    await load().catch(() => {})
    setBusy('')
  }

  const action = (u: any, name: string, done: string, extra = {}) =>
    run(u.id, () => apiPost('/api/users', { uid: u.id, action: name, ...extra }), done)

  if (loading) return <Layout title="Users"><div className="spinner-lg" /></Layout>
  if (!canAdmin(profile?.role)) return <Layout title="Users"><div className="text-muted">Admin access required.</div></Layout>

  return (
    <Layout title="Users">
      <h1 className="page-title mb-4">Users & Access</h1>
      {msg && <div className="alert alert-success mb-4">{msg}</div>}
      {err && <div className="alert alert-danger mb-4">{err}</div>}
      <div className="card mb-4">
        <h2 className="section-title mb-4">Invite User</h2>
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 200 }}><label className="label">Email address</label><input className="input" type="email" value={email} onChange={e => setEmail(e.target.value)} /></div>
          <div style={{ width: 180 }}><label className="label">Role</label>
            <select className="input" value={role} onChange={e => setRole(e.target.value as Role)}>{ASSIGNABLE_ROLES.map(r => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}</select>
          </div>
          <button disabled={!email || !!busy} className="btn btn-primary" onClick={() => run('invite', async () => { await apiPost('/api/invite', { email, role, companyId }); setEmail('') }, 'Invite emailed.')}>
            {busy === 'invite' ? 'Sending...' : '+ Send Invite'}
          </button>
        </div>
      </div>
      <div className="card" style={{ padding: 0, overflow: 'auto' }}>
        <table className="tbl">
          <thead><tr><th>User</th><th>Role</th><th>Status</th><th>Last sign-in</th><th>Actions</th></tr></thead>
          <tbody>
            {users.map(u => {
              const self = u.id === user?.uid
              const active = u.isActive !== false
              return (
                <tr key={u.id}>
                  <td><div style={{ fontWeight: 600 }}>{u.name}</div><div style={{ fontSize: 11, color: 'var(--text3)' }}>{u.email}</div></td>
                  <td>{self || u.role === 'superAdmin' ? (ROLE_LABELS as any)[u.role] : (
                    <select className="input" style={{ width: 150, padding: '4px 8px', fontSize: 12 }} value={u.role} disabled={busy === u.id} onChange={e => action(u, 'role', 'Role updated.', { role: e.target.value })}>
                      {ASSIGNABLE_ROLES.map(r => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                    </select>
                  )}</td>
                  <td><span className={`badge ${!active ? 'badge-red' : u.lastLoginAt ? 'badge-green' : 'badge-muted'}`}>{!active ? 'Blocked' : u.lastLoginAt ? 'Active' : 'Invited'}</span></td>
                  <td style={{ fontSize: 12 }}>{u.lastLoginAt ? fmtDate(u.lastLoginAt) : '—'}</td>
                  <td>{!self && (
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button className="btn btn-ghost btn-xs" disabled={busy === u.id} onClick={() => action(u, 'resend', 'Invite emailed again.')}>Resend invite</button>
                      <button className="btn btn-ghost btn-xs" disabled={busy === u.id} onClick={() => action(u, active ? 'block' : 'unblock', 'Access updated.')}>{active ? 'Block' : 'Unblock'}</button>
                      <button className="btn btn-danger btn-xs" disabled={busy === u.id} onClick={() => { if (confirm(`Delete ${u.email}?`)) action(u, 'delete', 'User deleted.') }}>Delete</button>
                    </div>
                  )}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </Layout>
  )
}
