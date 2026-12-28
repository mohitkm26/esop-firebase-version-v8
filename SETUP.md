# ESOP Manager — Setup Guide

## 1. Environment variables (Vercel → Settings → Environment Variables, or `.env.local`)

| Name | Value |
|---|---|
| NEXT_PUBLIC_FIREBASE_API_KEY, _AUTH_DOMAIN, _PROJECT_ID, _STORAGE_BUCKET, _MESSAGING_SENDER_ID, _APP_ID | Firebase Console → Project settings → Your apps |
| NEXT_PUBLIC_APP_URL | The app's address, e.g. https://your-app.vercel.app |
| FIREBASE_SERVICE_ACCOUNT | Firebase Console → Project settings → Service accounts → Generate new private key. Paste the whole JSON. **Secret.** |
| SUPER_ADMIN_EMAILS | Platform owner email(s), comma separated |
| OTP_SECRET | A long random string (32+ characters). **Secret.** |
| RESEND_API_KEY | From resend.com. **Secret.** |
| RESEND_FROM_EMAIL | An address on a domain verified in Resend, e.g. `ESOP Manager <esop@yourdomain.com>` |

Redeploy after changing any variable.

## 2. Firebase
- Authentication → Sign-in method: enable **Email/Password** and **Google**.
- Authentication → Settings → Authorized domains: add the app's domain.
- Publish `firestore.rules` and `storage.rules` (console or `firebase deploy --only firestore:rules,storage`).
  Storage rules read Firestore, so accept the permission prompt on first publish.

## 3. Run
`npm install && npm run dev`. Host on Vercel: the app needs server routes, so static hosting does not work.

## Upgrading from the earlier version
- Back up current rules before publishing the new ones.
- Check Firestore `users` for unexpected `superAdmin` accounts and remove them.
- Delete the `invites` collection (it holds temporary passwords) and resend invites to anyone who has not signed in.

## Architecture

Multi-tenant Firestore structure:
```
companies/{companyId}
companies/{companyId}/employees
companies/{companyId}/grants
companies/{companyId}/vestingEvents
companies/{companyId}/exercises
companies/{companyId}/valuations
companies/{companyId}/auditLogs
companies/{companyId}/notifications
companies/{companyId}/tickets

users/{uid}        ← global user profiles
otps/{id}          ← hashed one-time codes (server only)
platform_plans/{id} ← plan price, features, employee limit
contact_requests/  ← public contact form submissions
```

## Roles
superAdmin → companyAdmin → financeAdmin / hrAdmin / editor / employee / auditor / support

