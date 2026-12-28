import { adminDb, HttpError } from './admin'
import { DEFAULT_TEMPLATES, renderTemplate, TemplateKey } from '../email-templates'

const escapeHtml = (v: string) => v.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))

export async function sendMail(to: string, subject: string, html: string, fromName?: string) {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) throw new HttpError(500, 'Email is not configured: RESEND_API_KEY is missing.')
  const fromEnv = process.env.RESEND_FROM_EMAIL
  if (!fromEnv) throw new HttpError(500, 'Email is not configured: RESEND_FROM_EMAIL is missing.')
  const address = fromEnv.match(/<([^>]+)>/)?.[1] || fromEnv
  const from = fromName ? `"${fromName.replace(/["<>\r\n]/g, '')}" <${address}>` : fromEnv
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to, subject, html, text: html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() }),
  })
  if (!res.ok) {
    const data = await res.json().catch(() => ({} as any))
    throw new HttpError(502, `Email was not sent: ${data?.message || res.statusText}`)
  }
}

// Uses the company's saved template when there is one, otherwise the default.
export async function sendTemplate(companyId: string, key: TemplateKey, to: string, vars: Record<string, string>) {
  const [tpl, company] = await Promise.all([
    adminDb().doc(`companies/${companyId}/emailTemplates/${key}`).get(),
    adminDb().doc(`companies/${companyId}`).get(),
  ])
  const custom = tpl.data()
  const t = custom && custom.enabled !== false && custom.subject && custom.bodyHtml ? custom as { subject: string; bodyHtml: string } : DEFAULT_TEMPLATES[key]
  const companyName = company.data()?.companyName || company.data()?.name || 'Your company'
  // {{tempPassword}} may still be in older saved templates.
  const all: Record<string, string> = { tempPassword: '(set it using the link in this email)', companyName, ...vars }
  const safe = Object.fromEntries(Object.entries(all).map(([k, v]) => [k, escapeHtml(String(v ?? ''))]))
  await sendMail(to, renderTemplate(t.subject, all), renderTemplate(t.bodyHtml, safe), companyName)
}
