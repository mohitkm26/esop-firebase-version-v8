// Single source of truth for plans. platform_plans/{id} documents (edited in the OS panel) override these.
export const FEATURES = [
  { key: 'bulk_upload', label: 'Bulk CSV upload' },
  { key: 'email_letters', label: 'Email grant letters' },
  { key: 'employee_portal_auth', label: 'Employee portal' },
  { key: 'valuation', label: 'Valuations' },
  { key: 'reports', label: 'Reports' },
  { key: 'esop_cost', label: 'ESOP cost' },
  { key: 'audit_logs', label: 'Audit log' },
] as const

export type Feature = typeof FEATURES[number]['key']

export type PlanDef = {
  id: string; name: string; price: number; billingCycle: 'monthly' | 'annual'
  features: Feature[]; employeeLimit: number // 0 = unlimited
}

const BASIC: Feature[] = ['bulk_upload', 'email_letters', 'employee_portal_auth']
const PRO: Feature[] = [...BASIC, 'valuation', 'reports']

export const DEFAULT_PLANS: PlanDef[] = [
  { id: 'basic', name: 'Basic', price: 0, billingCycle: 'annual', features: BASIC, employeeLimit: 50 },
  { id: 'pro', name: 'Pro', price: 999, billingCycle: 'annual', features: PRO, employeeLimit: 0 },
  { id: 'advanced', name: 'Advanced', price: 4999, billingCycle: 'annual', features: [...PRO, 'esop_cost', 'audit_logs'], employeeLimit: 0 },
]

export function mergePlans(docs: any[]): PlanDef[] {
  const map = new Map<string, PlanDef>(DEFAULT_PLANS.map(p => [p.id, p]))
  docs.filter(d => d.schema === 2).forEach(d => map.set(d.id, {
    id: d.id, name: d.name, price: Number(d.price) || 0, billingCycle: d.billingCycle === 'monthly' ? 'monthly' : 'annual',
    features: (d.features || []) as Feature[], employeeLimit: Number(d.employeeLimit) || 0,
  }))
  return Array.from(map.values()).sort((a, b) => a.price - b.price)
}

export const priceLabel = (p: PlanDef) =>
  p.price ? `₹${p.price.toLocaleString('en-IN')}/${p.billingCycle === 'monthly' ? 'month' : 'year'}` : 'Free'

export const planFeatureList = (p: PlanDef) => [
  p.employeeLimit ? `Up to ${p.employeeLimit} employees` : 'Unlimited employees',
  'Grants and grant letters',
  ...FEATURES.filter(f => p.features.includes(f.key)).map(f => f.label),
]
