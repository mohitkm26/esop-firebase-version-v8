import { createContext, useContext, useEffect, useState, ReactNode } from 'react'
import { auth, db } from './firebase'
import { onAuthStateChanged, User, signOut } from 'firebase/auth'
import { doc, getDoc } from 'firebase/firestore'
import { apiPost } from './api'

export interface Profile {
  uid: string; email: string; name: string; photo: string
  role: string; isActive: boolean; companyId: string; employeeId?: string
}

interface AuthCtx {
  user: User|null; profile: Profile|null; loading: boolean; blocked: boolean
  needsSignup: boolean; authError: string
  effectiveRole: string
  employeeView: boolean
  canSwitchProfiles: boolean
  switchProfileView: (view: 'admin'|'employee') => void
  refreshProfile: () => Promise<void>
}

const Ctx = createContext<AuthCtx>({
  user:null, profile:null, loading:true, blocked:false, needsSignup:false, authError:'',
  effectiveRole:'', employeeView:false, canSwitchProfiles:false,
  switchProfileView: ()=>{}, refreshProfile: async()=>{}
})
export const useAuth = () => useContext(Ctx)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser]       = useState<User|null>(null)
  const [profile, setProfile] = useState<Profile|null>(null)
  const [loading, setLoading] = useState(true)
  const [blocked, setBlocked] = useState(false)
  const [needsSignup, setNeedsSignup] = useState(false)
  const [authError, setAuthError] = useState('')
  const [employeeView, setEmployeeView] = useState(false)

  async function loadProfile() {
    const res = await apiPost<{ status: 'ok' | 'blocked' | 'needs_signup'; profile?: Profile }>('/api/session')
    if (res.status === 'ok') { setProfile(res.profile!); setNeedsSignup(false); return }
    setProfile(null)
    if (res.status === 'blocked') { await signOut(auth); setUser(null); setBlocked(true); return }
    setNeedsSignup(true)
  }

  const refreshProfile = async () => {
    if (!user) return
    const snap = await getDoc(doc(db,'users',user.uid))
    if (snap.exists()) setProfile(snap.data() as Profile)
  }

  useEffect(() => {
    const stored = typeof window !== 'undefined' ? localStorage.getItem('profile_view_mode') : null
    setEmployeeView(stored === 'employee')
  }, [])

  useEffect(() => {
    if (!profile?.employeeId && employeeView) {
      setEmployeeView(false)
      if (typeof window !== 'undefined') localStorage.setItem('profile_view_mode', 'admin')
    }
  }, [profile?.employeeId, employeeView])

  const canSwitchProfiles = Boolean(profile?.employeeId && profile?.role && profile.role !== 'employee')
  const effectiveRole = employeeView && profile?.employeeId ? 'employee' : (profile?.role || '')

  function switchProfileView(view: 'admin'|'employee') {
    const nextEmployeeView = view === 'employee'
    if (nextEmployeeView && !profile?.employeeId) return
    setEmployeeView(nextEmployeeView)
    if (typeof window !== 'undefined') localStorage.setItem('profile_view_mode', nextEmployeeView ? 'employee' : 'admin')
  }

  useEffect(() => {
    return onAuthStateChanged(auth, async u => {
      setUser(u); setBlocked(false)
      if (!u) { setProfile(null); setNeedsSignup(false); setLoading(false); return }
      setLoading(true); setAuthError('')
      try { await loadProfile() } catch(e: any) { console.error('Auth error:', e); setAuthError(e.message) }
      setLoading(false)
    })
  }, [])

  return (
    <Ctx.Provider value={{
      user, profile, loading, blocked, needsSignup, authError, refreshProfile,
      effectiveRole, employeeView, canSwitchProfiles, switchProfileView,
    }}>
      {children}
    </Ctx.Provider>
  )
}
