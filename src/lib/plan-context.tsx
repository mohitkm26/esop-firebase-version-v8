import { createContext, useContext, useEffect, useState, ReactNode } from 'react'
import { db } from './firebase'
import { collection, doc, getDoc, getDocs } from 'firebase/firestore'
import { useAuth } from './auth-context'
import { DEFAULT_PLANS, Feature, mergePlans, PlanDef } from './plans'

export type Plan = string
export type { Feature }

export interface CompanyData {
  companyName?: string; logoUrl?: string; letterheadUrl?: string
  id?: string; name?: string
  address?: string; signatoryName?: string; signatoryTitle?: string
  plan: Plan; planExpiry?: string|null; onboarded?: boolean
  currency?: string; tandcTemplate?: string
  grantExpiryDays?: number; vestingCliff?: number; vestingPeriod?: number
  exerciseWindowDays?: number
  grant_template_url?: string; grant_template_name?: string
  grantTemplateUrl?: string; grantTemplateName?: string
  created_at?: string
}

interface PlanCtx {
  plan: Plan; planDef: PlanDef; plans: PlanDef[]; companyId: string; companyData: CompanyData|null
  loading: boolean; can: (f: Feature) => boolean
  refreshCompany: () => Promise<void>
}

const Ctx = createContext<PlanCtx>({
  plan:'basic', planDef:DEFAULT_PLANS[0], plans:DEFAULT_PLANS, companyId:'', companyData:null,
  loading:true, can:()=>false, refreshCompany:async()=>{}
})
export const usePlan = () => useContext(Ctx)

// Public: also used by the pricing page.
export async function loadPlans(): Promise<PlanDef[]> {
  try {
    const snap = await getDocs(collection(db, 'platform_plans'))
    return mergePlans(snap.docs.map(d => ({ ...d.data(), id: d.id })))
  } catch { return DEFAULT_PLANS }
}

export function PlanProvider({ children }: { children: ReactNode }) {
  const { user, profile, loading: authLoading } = useAuth()
  const [plan, setPlan]           = useState<Plan>('basic')
  const [plans, setPlans]         = useState<PlanDef[]>(DEFAULT_PLANS)
  const [companyId, setCompanyId] = useState('')
  const [companyData, setCompanyData] = useState<CompanyData|null>(null)
  const [loading, setLoading]     = useState(true)

  async function loadCompany(cid: string) {
    setCompanyId(cid)
    const [list, snap] = await Promise.all([loadPlans(), getDoc(doc(db,'companies',cid))])
    setPlans(list)
    const data = snap.exists() ? snap.data() as CompanyData : null
    const expired = data?.planExpiry && new Date(data.planExpiry) < new Date()
    setPlan(expired ? 'basic' : data?.plan || 'basic'); setCompanyData(data)
  }

  const refreshCompany = async () => {
    if (companyId) await loadCompany(companyId)
  }

  useEffect(() => {
    if (authLoading) return
    if (!user || !profile?.companyId) { setLoading(false); return }
    loadCompany(profile.companyId).catch(e => console.error(e)).finally(() => setLoading(false))
  }, [user, profile, authLoading])

  const planDef = plans.find(p => p.id === plan) || plans.find(p => p.id === 'basic') || DEFAULT_PLANS[0]
  const can = (f: Feature) => planDef.features.includes(f)
  return <Ctx.Provider value={{ plan, planDef, plans, companyId, companyData, loading, can, refreshCompany }}>{children}</Ctx.Provider>
}

export const PLAN_LABELS: Record<Plan,string> = {
  basic:'Basic (Free)', pro:'Pro', advanced:'Advanced'
}
export const PLAN_COLORS: Record<Plan,string> = {
  basic:'#6b6b6b', pro:'#2d5fa8', advanced:'#c8922a'
}
