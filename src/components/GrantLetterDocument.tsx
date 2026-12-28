import React from 'react'

export type Nomination = {
  nomineeName: string; relationship: string; address: string; age: string
  guardianName: string; guardianRelationship: string; guardianAddress: string
}

export const EMPTY_NOMINATION: Nomination = {
  nomineeName: '', relationship: '', address: '', age: '',
  guardianName: '', guardianRelationship: '', guardianAddress: '',
}

type Props = {
  grant: any; employee: any; branding: any
  schedule: { date?: string; options: number }[]
  nomination?: Partial<Nomination> | null
}

const toDate = (v: any) => {
  if (!v) return null
  const d = typeof v?.toDate === 'function' ? v.toDate() : typeof v?.seconds === 'number' ? new Date(v.seconds * 1000) : new Date(v)
  return Number.isNaN(d.getTime()) ? null : d
}

// 25th March, 2024
export const longDate = (v: any) => {
  const d = toDate(v)
  if (!d) return '—'
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'long', year: 'numeric' }).formatToParts(d)
  const get = (t: string) => parts.find(p => p.type === t)?.value || ''
  const day = Number(get('day'))
  const suffix = day % 10 === 1 && day !== 11 ? 'st' : day % 10 === 2 && day !== 12 ? 'nd' : day % 10 === 3 && day !== 13 ? 'rd' : 'th'
  return `${day}${suffix} ${get('month')}, ${get('year')}`
}

const dateTime = (v: any) => {
  const d = toDate(v)
  return d ? d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' IST' : ''
}

const ONES = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen']
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']

function words(n: number): string {
  if (n < 20) return ONES[n]
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : '')
  for (const [size, name] of [[10000000, 'Crore'], [100000, 'Lakh'], [1000, 'Thousand'], [100, 'Hundred']] as [number, string][]) {
    if (n >= size) return `${words(Math.floor(n / size))} ${name}${n % size ? ' ' + words(n % size) : ''}`
  }
  return ''
}

export const rupeesInWords = (amount: number) => {
  const paise = Math.round(amount * 100)
  const p = paise % 100
  return `Indian Rupees ${words(Math.floor(paise / 100))}${p ? ` and ${words(p)} Paise` : ''} Only`
}

const CSS = `
.gl{background:#fff;color:#000;font-family:Calibri,Carlito,Arial,sans-serif;font-size:13.5px;line-height:1.55}
.gl p{margin:0 0 10px}
.gl-page{display:flex;flex-direction:column;min-height:1040px;padding:28px 56px 20px;box-sizing:border-box;border-bottom:8px solid #ddd}
.gl-head{display:flex;justify-content:space-between;align-items:flex-start;min-height:64px;margin-bottom:18px;font-size:10px}
.gl-head img{max-height:60px;max-width:200px;object-fit:contain}
.gl-body{flex:1}
.gl-title{text-align:center;font-weight:700;text-decoration:underline;margin-bottom:16px}
.gl-foot{display:flex;justify-content:space-between;gap:16px;border-top:1px solid #ccc;padding-top:8px;font-size:10.5px;color:#444;white-space:pre-line}
.gl table{width:100%;border-collapse:collapse;margin:8px 0 18px}
.gl td,.gl th{border:1px solid #000;padding:4px 8px;text-align:left;vertical-align:top;color:#000}
.gl .gl-vest th{background:#1c4587;color:#fff;text-align:center;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.gl .gl-vest td{text-align:center}
.gl .gl-terms td{border:0;padding:5px 0}
.gl ol{padding-left:22px;margin:6px 0;list-style:decimal}
.gl li{text-align:justify;margin-bottom:2px}
.gl-sign{margin-top:18px;page-break-inside:avoid}
.gl-digital{display:inline-block;border:1px solid #1e7e34;color:#1e7e34;border-radius:4px;padding:4px 10px;font-size:11.5px;line-height:1.4;margin:4px 0}
@media print{@page{size:A4;margin:8mm}.gl-page{min-height:275mm;padding:0 8mm;border:0;page-break-after:always}.gl-page:last-child{page-break-after:auto}}
`

export default function GrantLetterDocument({ grant, employee, branding, schedule, nomination }: Props) {
  const company = branding.companyName || 'Company'
  const scheme = branding.schemeName || grant?.esopPlanName || `${company} Employee Stock Option Scheme`
  const name = employee?.name || grant?.employeeName || '—'
  const options = Number(grant?.totalOptions || 0)
  const price = Number(grant?.exercisePrice || 0)
  const offerDate = grant?.issuedAt || grant?.createdAt || grant?.grantDate
  const accepted = grant?.status === 'accepted' || !!grant?.acceptedAt
  const signDate = accepted ? longDate(grant?.acceptedAt) : ''
  const n = nomination || {}
  const total = schedule.reduce((s, r) => s + (r.options || 0), 0)

  const page = (num: number, children: React.ReactNode) => (
    <section className="gl-page">
      <div className="gl-head">
        <span>{grant?.grantNumber ? `Grant Ref: ${grant.grantNumber}` : ''}</span>
        {branding.logoUrl ? <img src={branding.logoUrl} alt={company} /> : <strong style={{ fontSize: 16 }}>{company}</strong>}
      </div>
      <div className="gl-body">{children}</div>
      <div className="gl-foot">
        <div>{branding.footerText || [company, branding.address, branding.website].filter(Boolean).join('\n')}</div>
        <div>{num}</div>
      </div>
    </section>
  )

  const addressBlock = (
    <p><strong>{company}</strong><br /><span style={{ whiteSpace: 'pre-line' }}>{branding.address}</span></p>
  )

  const employeeSignature = () => (
    <div className="gl-sign">
      <p>Name : {accepted ? name : ''}</p>
      <div style={{ marginBottom: 10 }}>
        Signature :{' '}
        {!accepted ? '' : grant?.acceptanceMethod === 'otp_verified' ? (
          <span className="gl-digital">
            <strong>Digitally signed by {name}</strong><br />
            OTP verified{grant.acceptedBy ? ` (${grant.acceptedBy})` : ''}<br />
            {dateTime(grant.acceptedAt)}
          </span>
        ) : grant?.acceptanceMethod === 'offline_signed' ? 'Signed offline (signed copy held by the Company)' : 'Acceptance recorded by the Company'}
      </div>
      <p>Date : {signDate}</p>
    </div>
  )

  return (
    <div className="gl">
      <style dangerouslySetInnerHTML={{ __html: CSS }} />

      {page(1, <>
        <p className="gl-title">LETTER OF GRANT</p>
        <p><strong>Date:</strong> {longDate(offerDate)}</p>
        <p>To,<br />{name}{employee?.designation && <><br />{employee.designation}</>}{employee?.employeeCode && <><br />{employee.employeeCode}</>}</p>
        <p><strong>Subject: Grant of Options</strong></p>
        <p>Dear {name}</p>
        <p>You have been selected by {company} (&ldquo;Company&rdquo;) to participate in the {scheme} subject to terms of the ESOS, which is an integral part of this letter.</p>
        <p>The details of Options being granted to you under the ESOS as determined by the Company are as below:</p>
        <table className="gl-terms"><tbody>
          <tr><td><strong>Grant Date:</strong></td><td><strong>{longDate(grant?.grantDate)}</strong></td></tr>
          <tr><td><strong>Number of Options granted:</strong></td><td><strong>{options.toLocaleString('en-IN')}</strong></td></tr>
          <tr><td><strong>Number of share per Option:</strong></td><td><strong>One Share</strong></td></tr>
          <tr><td><strong>Exercise Price per share:</strong></td><td><strong>₹{price.toLocaleString('en-IN')}<br />({rupeesInWords(price)})</strong></td></tr>
        </tbody></table>
        <p>Subject to the terms and conditions specified in the ESOS and subject to your continued employment with the Company, the options granted to you as above shall vest as per the Schedule below, subject to fulfilment of the following conditions:</p>
      </>)}

      {page(2, <>
        <p><strong>A. Vesting Schedule</strong></p>
        <table className="gl-vest">
          <thead>
            <tr><th rowSpan={2}>Scheduled Vesting Dates</th><th rowSpan={2}>Vesting %</th><th rowSpan={2}>Total Vesting %</th><th colSpan={2}>Number of Options scheduled for vesting</th></tr>
            <tr><th>Option Vesting</th><th>Total Vesting</th></tr>
          </thead>
          <tbody>
            {schedule.length === 0 ? <tr><td colSpan={5}>No vesting schedule available.</td></tr> : schedule.map((r, i) => {
              const cum = schedule.slice(0, i + 1).reduce((s, x) => s + (x.options || 0), 0)
              return (
                <tr key={i}>
                  <td>{longDate(r.date)}</td>
                  <td>{total ? (r.options / total * 100).toFixed(2) : '0.00'}%</td>
                  <td>{total ? (cum / total * 100).toFixed(2) : '0.00'}%</td>
                  <td>{r.options.toLocaleString('en-IN')}</td>
                  <td>{cum.toLocaleString('en-IN')}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <p><strong>B. Terms and Conditions</strong></p>
        <ol>
          <li>The offer is made to you personally and may be accepted only by you within 7 days of this offer.</li>
          <li>If the offer is accepted as above, options will be granted on <strong>{longDate(grant?.grantDate)}</strong> and vesting would occur as per the Vesting Schedule mentioned above.</li>
          <li>The offer may be accepted by you by completing this form and delivery of the same to the Company on or before 7 days from this letter (&ldquo;Closing Date&rdquo;).</li>
          <li>Any failure to return the acceptance form duly completed on or before the Closing Date shall, unless determined by the Board or the Management Committee of the Company, be deemed to be a rejection of the offer and any acceptance received after the Closing Date shall not be valid.</li>
          <li>On delivery of the acceptance form duly completed, you shall be deemed to have irrevocably waived any entitlement, by way of compensation for loss of office or otherwise howsoever, to any sum or other benefit to compensate you for loss of any rights under this ESOS.</li>
          <li>The exercise period for the Options granted (&ldquo;Exercise Period&rdquo;) shall be as defined in the ESOS.</li>
          <li>The acceptance of the Grant is entirely voluntary and the Company or the Board, does not guarantee any return on Shares.</li>
          <li>By accepting a Grant of Option, you shall be deemed to have expressly acknowledged that the Grant of Option does not constitute guarantee or continuity of employment and the Company shall reserve the right to terminate your employment in accordance with the terms of employment.</li>
          <li>You shall, before accepting a Grant of Option, obtain all necessary consents, if any, that may be required to enable you to accept the Grant of Option and the Company to allot and issue to you in accordance with the provisions of this ESOS, the Shares due to be allotted and issued upon the Exercise of your vested Options. By accepting a Grant of Option and/ or submitting the Exercise form, are therefore deemed to have represented to the Company, that you have obtained all such consents.</li>
          <li>You shall not divulge the details of the ESOS and/or your holdings to any person except with the prior written permission of the Board, unless so required to do under any statutes or regulations applicable to you.</li>
        </ol>
      </>)}

      {page(3, <>
        <p>Congratulations on receiving this offer, which comes to you in recognition of your continuous endeavour towards improving the business results of the Company. We are confident that you will continue to contribute to the activities of the Company with a sense of ownership and commitment. Your enthusiasm and the spirit to excel will have a positive impact on the performance and image of our Company.</p>
        <p>A copy of the ESOS specifying the terms and conditions applicable to the Options being granted are attached herewith.</p>
        <p>Thanking you,</p>
        <div className="gl-sign">
          <p><strong>For {company}</strong></p>
          {branding.signatorySignatureUrl
            ? <img src={branding.signatorySignatureUrl} alt="Signatory signature" style={{ height: 56, objectFit: 'contain' }} />
            : <div style={{ height: 56 }} />}
          {grant?.signatoryApprovalMethod === 'otp_verified' && (
            <div><span className="gl-digital"><strong>Digitally signed</strong> · OTP verified<br />{dateTime(grant.signatoryApprovedAt)}</span></div>
          )}
          <p><strong>{branding.signatoryName || '________________'}<br />{branding.signatoryTitle || '________________'}</strong><br />Date: {longDate(offerDate)}</p>
        </div>
      </>)}

      {page(4, <>
        <p className="gl-title">Annexure &lsquo;B&rsquo;<br />Form II<br />ACCEPTANCE FORM</p>
        <p>{name}{employee?.designation && <><br />{employee.designation}</>}</p>
        {addressBlock}
        <p><strong>Sub:</strong> Issuance of options for <strong>{options.toLocaleString('en-IN')}</strong> Shares</p>
        <p>Dear Sir,</p>
        <p>This refers to your Letter of Grant dated <strong>{longDate(grant?.grantDate)}</strong> offering me <strong>{options.toLocaleString('en-IN')}</strong> options under the <strong>{scheme}</strong>.</p>
        <p>Capitalized terms used, but not defined, herein shall have the meaning ascribed to such terms under the <strong>{scheme}</strong>.</p>
        <p>I hereby confirm that I have carefully read the <strong>{scheme}</strong> and convey my unconditional acceptance / rejection of the offer for the Options granted to me. I agree to conform to all rules, regulations, terms and conditions contained in the <strong>{scheme}</strong> (as may be revised from time to time), the terms and conditions contained in the Letter of Grant, the Applicable Laws and any additional conditions or restrictions imposed by the Company. I expressly agree and acknowledge that the Options granted to me under the Letter of Grant does not constitute a part of my compensation for my employment with the Company.</p>
        <p>I further agree and undertake to be bound by the Shareholders&rsquo; Agreement Articles of Association (including but not limited to the right of first refusal, tag along right and drag along right, and other similar rights under the Shareholders&rsquo; Agreement) upon Exercise of the Options and becoming shareholder, and to sell my Shares (which I acquire upon Exercise) in any Liquidation Event in accordance with the Shareholders&rsquo; Agreement and the Articles of Association, or where the Shareholders Agreement and the Articles of Association do not provide for the manner of sale contemplated, on such terms and conditions as may be decided by the Board or the Management Committee.</p>
        <p>Thanking you,<br />Yours sincerely,</p>
        {employeeSignature()}
      </>)}

      {page(5, <>
        <p className="gl-title">NOMINATION FORM</p>
        <p>Date: {longDate(offerDate)}</p>
        <p>To,</p>
        <p style={{ marginBottom: 0 }}><strong>Board of Directors</strong></p>
        {addressBlock}
        <p>Dear Sir,</p>
        <p>In respect of the options to be Exercised by me under the <strong>{scheme}</strong> of the Company, I hereby appoint my following person as my nominee. The details of the nomination are as follows:</p>
        <table><tbody>
          <tr><td style={{ width: '55%' }}>Name of Employee in Full</td><td>{name}</td></tr>
          <tr><th colSpan={2}>NOMINEE DETAILS</th></tr>
          <tr><td>Name in Full</td><td>{n.nomineeName}</td></tr>
          <tr><td>Relationship with the Employee</td><td>{n.relationship}</td></tr>
          <tr><td>Address</td><td>{n.address}</td></tr>
          <tr><td>Age</td><td>{n.age}</td></tr>
          <tr><th colSpan={2}>GUARDIAN DETAILS (If any)</th></tr>
          <tr><td>Name in Full</td><td>{n.guardianName || (n.nomineeName ? 'NA' : '')}</td></tr>
          <tr><td>Relationship with Nominee</td><td>{n.guardianRelationship || (n.nomineeName ? 'NA' : '')}</td></tr>
          <tr><td>Address</td><td>{n.guardianAddress || (n.nomineeName ? 'NA' : '')}</td></tr>
        </tbody></table>
        <p>Yours faithfully,</p>
        {employeeSignature()}
      </>)}

      {branding.tandcTemplate && page(6, <>
        <p className="gl-title">Annexure — Additional Terms and Conditions</p>
        <div style={{ whiteSpace: 'pre-wrap' }}>{branding.tandcTemplate}</div>
      </>)}
    </div>
  )
}
