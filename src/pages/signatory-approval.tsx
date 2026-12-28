import { useEffect, useState } from 'react'
import { useRouter } from 'next/router'
import { apiPost } from '@/lib/api'

export default function SignatoryApprovalPage() {
  const router = useRouter()
  const { companyId, grantId } = router.query as { companyId: string; grantId: string }
  const [grant, setGrant] = useState<any>(null)
  const [otpStep, setOtpStep] = useState<'send' | 'verify'>('send')
  const [otpValue, setOtpValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  const call = (action: string, extra: Record<string, any> = {}) =>
    apiPost<any>('/api/otp', { purpose: 'signatory', action, companyId, grantId, ...extra })

  useEffect(() => {
    if (!companyId || !grantId) return
    call('info').then(setGrant).catch(e => setErr(e.message))
  }, [companyId, grantId])

  async function sendOTP() {
    setBusy(true); setErr('')
    try { await call('send'); setOtpStep('verify') }
    catch (e: any) { setErr(e.message) }
    setBusy(false)
  }

  async function verifyOTPAndApprove() {
    setBusy(true); setErr('')
    try {
      const res = await call('verify', { otp: otpValue })
      setMsg('✅ Approved. ' + (res.emailError ? `The employee email failed: ${res.emailError}` : 'The grant letter has been sent to the employee.'))
    } catch (e: any) { setErr(e.message) }
    setBusy(false)
  }

  return (
    <div style={{ maxWidth: 640, margin: '40px auto', padding: 20, border: '1px solid #e5e7eb', borderRadius: 12, fontFamily: 'Inter, Arial, sans-serif' }}>
      <h1 style={{ marginBottom: 10 }}>Signatory Approval</h1>
      {!grant ? <p>{err || 'Loading grant details…'}</p> : (
        <>
          <p>Please approve grant <strong>{grant.grantNumber}</strong> for <strong>{grant.employeeName}</strong>.</p>
          <p style={{ fontSize: 13, color: '#4b5563' }}>{grant.pending ? <>OTP will be sent to: <strong>{grant.maskedEmail || 'Not configured'}</strong></> : 'This grant is not waiting for approval.'}</p>
          {err && <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', borderRadius: 8, padding: 10, marginBottom: 10 }}>{err}</div>}
          {msg && <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', color: '#065f46', borderRadius: 8, padding: 10, marginBottom: 10 }}>{msg}</div>}
          {otpStep === 'send' ? (
            <button disabled={busy || !grant.maskedEmail || !grant.pending} onClick={sendOTP} style={{ padding: '10px 16px', borderRadius: 8, background: '#1d4ed8', color: '#fff', border: 0 }}>
              {busy ? 'Sending OTP...' : 'Send OTP to Signatory'}
            </button>
          ) : (
            <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end' }}>
              <div>
                <label style={{ display: 'block', fontSize: 12, marginBottom: 6 }}>Enter OTP</label>
                <input value={otpValue} onChange={e => setOtpValue(e.target.value.replace(/\D/g, '').slice(0, 6))} maxLength={6} style={{ padding: 10, borderRadius: 8, border: '1px solid #d1d5db', width: 140, fontFamily: 'monospace', letterSpacing: 4 }} />
              </div>
              <button disabled={busy || otpValue.length !== 6} onClick={verifyOTPAndApprove} style={{ padding: '10px 16px', borderRadius: 8, background: '#166534', color: '#fff', border: 0 }}>
                {busy ? 'Verifying...' : 'Verify & Approve'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
