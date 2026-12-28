import { apiPost } from '@/lib/api'

// Sends the grant to the signatory or the employee. Throws with the reason if the email fails.
export async function routeGrantForApproval(input: { companyId: string; grantId: string }) {
  await apiPost('/api/send-email', { type: 'grant', companyId: input.companyId, grantId: input.grantId })
}
