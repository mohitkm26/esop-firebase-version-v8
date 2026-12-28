import { useEffect, useState } from 'react'
import { useRouter } from 'next/router'
import { sendEmailVerification, signOut } from 'firebase/auth'
import { auth } from '@/lib/firebase'
import { useAuth } from '@/lib/auth-context'
import { usePlan } from '@/lib/plan-context'
import { apiPost } from '@/lib/api'

export default function Onboarding() {
  const { user, profile, loading, needsSignup } = useAuth()
  const { companyData } = usePlan()
  const router = useRouter()
  const [companyName, setCompanyName] = useState('')
  const [address, setAddress] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  useEffect(() => {
    if (loading) return
    if (!user) router.replace('/login')
    else if (!needsSignup && (profile?.role !== 'companyAdmin' || companyData?.onboarded)) router.replace('/')
  }, [user, loading, needsSignup, profile, companyData])

  async function create() {
    setBusy(true); setMsg('')
    try {
      await auth.currentUser!.getIdToken(true) // picks up a just-completed email verification
      await apiPost('/api/signup', { companyName, address })
      window.location.href = '/dashboard'
    } catch (e: any) { setMsg(e.message); setBusy(false) }
  }

  async function resend() {
    try { await sendEmailVerification(auth.currentUser!); setMsg('Verification email sent.') }
    catch (e: any) { setMsg(e.message) }
  }

  if (loading || !user) return <div style={{ minHeight:'100vh', display:'flex', alignItems:'center', justifyContent:'center' }}><div className="spinner-lg"/></div>

  return (
    <div style={{ minHeight:'100vh', background:'var(--bg)', display:'flex', alignItems:'center', justifyContent:'center', padding:24 }}>
      <div className="card" style={{ width:'100%', maxWidth:460, display:'flex', flexDirection:'column', gap:14 }}>
        <h2 style={{ fontSize:20, fontWeight:800 }}>Set up your company</h2>
        <p style={{ fontSize:13, color:'var(--text2)' }}>You are signing up as {user.email} on the free Basic plan.</p>
        {!user.emailVerified && (
          <div className="alert alert-warning">
            Open the verification link we emailed you, then continue.{' '}
            <button onClick={resend} className="btn btn-ghost btn-xs">Resend</button>
          </div>
        )}
        {msg && <div className="alert alert-info">{msg}</div>}
        <div><label className="label">Company name *</label><input className="input" value={companyName} onChange={e=>setCompanyName(e.target.value)}/></div>
        <div><label className="label">Company address</label><textarea className="input" rows={3} value={address} onChange={e=>setAddress(e.target.value)}/></div>
        <button onClick={create} disabled={busy || !companyName.trim()} className="btn btn-primary" style={{ justifyContent:'center' }}>{busy ? 'Creating...' : 'Create company'}</button>
        <button onClick={()=>signOut(auth)} className="btn btn-ghost btn-sm">Sign out</button>
      </div>
    </div>
  )
}
