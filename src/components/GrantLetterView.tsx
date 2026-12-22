import { useEffect, useMemo, useState } from 'react'
import Head from 'next/head'
import { doc, getDoc, serverTimestamp, updateDoc } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { useAuth } from '@/lib/auth-context'
import GrantLetterDocument, { EMPTY_NOMINATION, Nomination } from '@/components/GrantLetterDocument'

type VestingRow = { id?: string; vestDate?: string; date?: string; optionsCount?: number; quantity?: number }
type BrandingConfig = { logoUrl?: string; companyName?: string; address?: string; website?: string; email?: string; footerText?: string; signatoryName?: string; signatoryTitle?: string; signatorySignatureUrl?: string; tandcTemplate?: string; schemeName?: string }
type Props = {
  grant: any; employee: any; company: any
  vestingEvents?: VestingRow[]; companyId?: string
  onGrantUpdated?: (updates: Record<string, any>) => void
  readOnly?: boolean
}

export default function GrantLetterView({ grant, employee, company, vestingEvents = [], companyId, onGrantUpdated, readOnly }: Props) {
  const { user, profile } = useAuth()
  const [actionBusy, setActionBusy] = useState(false)
  const [toast, setToast] = useState('')
  const [branding, setBranding] = useState<BrandingConfig>({})
  const [showOTP, setShowOTP] = useState(false)
  const [otpStep, setOtpStep] = useState<'send' | 'enter'>('send')
  const [otpHash, setOtpHash] = useState('')
  const [otpValue, setOtpValue] = useState('')
  const [otpErr, setOtpErr] = useState('')
  const [showReject, setShowReject] = useState(false)
  const [rejectReason, setRejectReason] = useState('')
  const [nomination, setNomination] = useState<Nomination>({ ...EMPTY_NOMINATION, ...(grant?.nomination || {}) })
  const [nomErr, setNomErr] = useState('')

  const isMinor = !!nomination.age && Number(nomination.age) < 18

  function startAccept() {
    const required: (keyof Nomination)[] = ['nomineeName', 'relationship', 'address', 'age']
    if (isMinor) required.push('guardianName', 'guardianRelationship', 'guardianAddress')
    if (required.some(k => !nomination[k].trim())) {
      setNomErr(isMinor ? 'Complete the nominee and guardian details before accepting.' : 'Complete the nominee details before accepting.')
      return
    }
    setNomErr(''); setShowOTP(true); setOtpStep('send')
  }

  const grantDocPathCompanyId = companyId || profile?.companyId || grant?.companyId || company?.id

  useEffect(() => {
    if (!grantDocPathCompanyId) return
    const loadBranding = async () => {
      const [brandingSnap, companySnap] = await Promise.all([
        getDoc(doc(db, 'companies', grantDocPathCompanyId, 'settings', 'branding')),
        getDoc(doc(db, 'companies', grantDocPathCompanyId)),
      ])
      const b = brandingSnap.exists() ? brandingSnap.data() : {}
      const c = companySnap.exists() ? companySnap.data() : {}
      setBranding({
        logoUrl: (b as any).logoUrl || (c as any).logoUrl || '',
        companyName: (b as any).companyName || (c as any).companyName || (c as any).name || 'Company',
        address: (b as any).address || (c as any).address || '',
        website: (b as any).website || (c as any).website || '',
        email: (b as any).email || (c as any).contactEmail || '',
        footerText: (b as any).footerText || '',
        schemeName: (c as any).esopSchemeName || '',
        signatoryName: (c as any).signatoryName || '',
        signatoryTitle: (c as any).signatoryTitle || '',
        signatorySignatureUrl: (c as any).signatorySignatureUrl || '',
        tandcTemplate: (c as any).tandcTemplate || '',
      })
    }
    loadBranding()
  }, [grantDocPathCompanyId, company])

  const schedule = useMemo(() => {
    if (vestingEvents.length > 0) {
      return [...vestingEvents]
        .sort((a, b) => String(a.vestDate || a.date || '').localeCompare(String(b.vestDate || b.date || '')))
        .map(ev => ({ date: ev.vestDate || ev.date, options: ev.optionsCount || ev.quantity || 0 }))
    }
    if (Array.isArray(grant?.vestingSchedule)) {
      return grant.vestingSchedule.map((r: any) => ({ date: r.date, options: r.quantity || r.optionsCount || 0 }))
    }
    return []
  }, [vestingEvents, grant?.vestingSchedule])

  const status = grant?.status || 'issued'
  const isAccepted = ['accepted', 'active', 'exercised'].includes(status)
  const isRejected = status === 'rejected'
  const isFinal = isAccepted || isRejected

  // ── OTP-based acceptance ────────────────────────────────────────────────────
  async function sendOTP() {
    setActionBusy(true); setOtpErr('')
    try {
      const email = employee?.email || profile?.email
      const res = await fetch('/api/otp', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'generate', email, purpose: 'grant_acceptance' }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setOtpHash(data.hash)
      setOtpStep('enter')
    } catch (e: any) { setOtpErr(e.message || 'Failed to send OTP') }
    setActionBusy(false)
  }

  async function verifyAndAccept() {
    if (!otpValue || otpValue.length !== 6) { setOtpErr('Enter the 6-digit OTP'); return }
    setActionBusy(true); setOtpErr('')
    try {
      const email = employee?.email || profile?.email
      const res = await fetch('/api/otp', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'verify', email, otp: otpValue, hash: otpHash }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      // OTP valid — record acceptance
      const updates: Record<string, any> = {
        status: 'accepted', acceptedAt: serverTimestamp(),
        acceptedBy: email || '', locked: true, updatedAt: serverTimestamp(),
        acceptanceMethod: 'otp_verified',
        nomination: isMinor ? nomination : { ...nomination, guardianName: '', guardianRelationship: '', guardianAddress: '' },
      }
      await updateDoc(doc(db, 'companies', grantDocPathCompanyId, 'grants', grant.id), updates)
      onGrantUpdated?.(updates)
      setToast('✅ Grant accepted and locked. Your acceptance has been recorded.')
      setShowOTP(false)
    } catch (e: any) { setOtpErr(e.message || 'OTP verification failed') }
    setActionBusy(false)
  }

  async function rejectGrant() {
    setActionBusy(true)
    try {
      const updates: Record<string, any> = {
        status: 'rejected', rejectedAt: serverTimestamp(),
        rejectedBy: employee?.email || profile?.email || '',
        rejectionReason: rejectReason || null, updatedAt: serverTimestamp(),
      }
      await updateDoc(doc(db, 'companies', grantDocPathCompanyId, 'grants', grant.id), updates)
      onGrantUpdated?.(updates)
      setToast('Grant rejected. HR has been notified.')
      setShowReject(false)
    } catch (e: any) { setToast('Error: ' + e.message) }
    setActionBusy(false)
  }

  function printLetter() {
    const content = document.getElementById('grant-letter-container')
    if (!content) { alert('Grant content not found'); return }
    const w = window.open('', '_blank')
    if (!w) { alert('Popup blocked. Please allow popups.'); return }
    w.document.write(`<html><head><title>Grant Letter — ${grant?.grantNumber}</title><style>body{margin:0;background:#fff}</style></head><body>${content.innerHTML}</body></html>`)
    w.document.close()
    Promise.all(Array.from(w.document.images).map(img => img.complete ? null : new Promise(done => { img.onload = img.onerror = done })))
      .then(() => setTimeout(() => { w.print(); w.close() }, 300))
  }

  const isEmployee = profile?.role === 'employee'
  const canAct = isEmployee && !isFinal && !readOnly

  return (
    <>
      <Head><title>Grant Letter — {grant?.grantNumber}</title></Head>
      <div style={{ maxWidth: 900, margin: '0 auto', border: '1px solid var(--border)', borderRadius: 12, background: 'var(--bg)', overflow: 'hidden' }}>

        {/* Letter content */}
        <div id="grant-letter-container" style={{ overflowX: 'auto' }}>
          <GrantLetterDocument
            grant={grant} employee={employee} branding={branding} schedule={schedule}
            nomination={grant?.nomination ?? (canAct ? nomination : null)}
          />
        </div>

        {isRejected && grant?.rejectionReason && (
          <div style={{ padding: '12px 20px', fontSize: 13 }}><strong>Rejection reason:</strong> {grant.rejectionReason}</div>
        )}

        {/* Nomination details, captured before signing */}
        {canAct && (
          <div style={{ padding: '16px 24px', borderTop: '1px solid var(--border)' }}>
            <p style={{ marginBottom: 12 }}><strong>Nomination details</strong> (required to accept)</p>
            {nomErr && <div className="alert alert-danger mb-3">{nomErr}</div>}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 12 }}>
              {([
                ['nomineeName', 'Nominee name in full'], ['relationship', 'Relationship with employee'],
                ['address', 'Nominee address'], ['age', 'Nominee age'],
                ...(isMinor ? [['guardianName', 'Guardian name in full'], ['guardianRelationship', 'Guardian relationship with nominee'], ['guardianAddress', 'Guardian address']] : []),
              ] as [keyof Nomination, string][]).map(([key, label]) => (
                <div key={key}>
                  <label className="label">{label}</label>
                  <input
                    className="input" type={key === 'age' ? 'number' : 'text'} min={0} value={nomination[key]}
                    disabled={showOTP && otpStep === 'enter'}
                    onChange={e => setNomination(n => ({ ...n, [key]: e.target.value }))}
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* OTP Accept Modal */}
        {showOTP && (
          <div style={{ padding: '16px 24px', background: 'rgba(45,95,168,0.05)', borderTop: '1px solid rgba(45,95,168,0.2)' }}>
            {otpStep === 'send' ? (
              <div>
                <p style={{ marginBottom: 12 }}><strong>Accept via OTP Verification</strong></p>
                <p style={{ fontSize: 13, marginBottom: 16 }}>An OTP will be sent to <strong>{employee?.email || profile?.email}</strong>. Enter it to confirm your acceptance.</p>
                {otpErr && <div className="alert alert-danger mb-3">{otpErr}</div>}
                <div style={{ display: 'flex', gap: 10 }}>
                  <button onClick={sendOTP} disabled={actionBusy} className="btn btn-primary btn-sm">{actionBusy ? 'Sending...' : 'Send OTP'}</button>
                  <button onClick={() => { setShowOTP(false); setOtpErr('') }} className="btn btn-ghost btn-sm">Cancel</button>
                </div>
              </div>
            ) : (
              <div>
                <p style={{ marginBottom: 12 }}><strong>Enter the 6-digit OTP</strong> sent to {employee?.email || profile?.email}</p>
                {otpErr && <div className="alert alert-danger mb-3">{otpErr}</div>}
                <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end' }}>
                  <div>
                    <label className="label">OTP Code</label>
                    <input
                      className="input" style={{ width: 140, fontFamily: 'monospace', fontSize: 20, letterSpacing: 4, textAlign: 'center' }}
                      maxLength={6} value={otpValue} onChange={e => setOtpValue(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="000000" autoFocus
                    />
                  </div>
                  <button onClick={verifyAndAccept} disabled={actionBusy || otpValue.length !== 6} className="btn btn-success btn-sm">
                    {actionBusy ? 'Verifying...' : '✓ Verify & Accept'}
                  </button>
                  <button onClick={() => setOtpStep('send')} className="btn btn-ghost btn-sm">Resend OTP</button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Reject Modal */}
        {showReject && (
          <div style={{ padding: '16px 24px', background: 'rgba(239,68,68,0.04)', borderTop: '1px solid rgba(239,68,68,0.2)' }}>
            <p style={{ marginBottom: 12 }}><strong>Reject Grant</strong></p>
            <p style={{ fontSize: 13, marginBottom: 12 }}>Please provide a reason for rejection (optional). This cannot be undone.</p>
            <textarea className="input mb-3" rows={3} value={rejectReason} onChange={e => setRejectReason(e.target.value)} placeholder="Reason for rejection (optional)..." />
            <div style={{ display: 'flex', gap: 10 }}>
              <button onClick={rejectGrant} disabled={actionBusy} className="btn btn-danger btn-sm">{actionBusy ? 'Rejecting...' : '✕ Confirm Rejection'}</button>
              <button onClick={() => setShowReject(false)} className="btn btn-ghost btn-sm">Cancel</button>
            </div>
          </div>
        )}

        {/* Action Bar */}
        <div style={{ position: 'sticky', bottom: 0, borderTop: '1px solid var(--border)', background: 'var(--bg2)', padding: '12px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div style={{ fontSize: 12, color: isAccepted ? '#2d7a4f' : isRejected ? 'var(--danger)' : 'var(--text2)' }}>
            {isAccepted ? '🔒 Accepted & frozen — no further changes possible' : isRejected ? '❌ Grant rejected' : 'Review the full letter including annexure before taking action'}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn btn-secondary btn-sm" onClick={printLetter}>🖨 Print / Save PDF</button>
            {canAct && !showOTP && !showReject && (
              <>
                <button className="btn btn-danger btn-sm" onClick={() => setShowReject(true)}>✕ Reject Grant</button>
                <button className="btn btn-success btn-sm" onClick={startAccept}>✓ Accept Grant</button>
              </>
            )}
          </div>
        </div>
      </div>

      {toast && <div className="alert alert-success" style={{ marginTop: 12, maxWidth: 900, margin: '12px auto 0' }}>{toast}</div>}
    </>
  )
}
