# AcademiCraft AI Security Specification

## 1. Data Invariants
1. A `UserProfile` document at `/users/{userId}` can only be created by the matching verified user (`request.auth.uid == userId`), and must initialize with `planTier: 'free'`, `status: 'active'`, `creditsRemaining: 1`, and `tokensUsed: 0`. Users cannot self-assign `student_pro` or `single_pass` without an admin or verified order, and cannot modify `uid` or `createdAt`.
2. An `AcademicDocument` at `/documents/{docId}` must belong to `request.auth.uid` on creation (`incoming().ownerId == request.auth.uid`), with `unlockedExport == false` unless the user is on `student_pro` or `isAdmin()`. `ownerId` and `createdAt` are immutable.
3. Once an `AcademicDocument` reaches `status == 'completed'`, structural content updates are locked unless transitioned back by owner or modified by `isAdmin()`.
4. `PricingPlan` documents at `/pricing_plans/{planId}` are publicly readable for storefront/paywall pricing display, and writable exclusively by `isAdmin()`.
5. `PaymentOrder` documents at `/orders/{orderId}` can only be created for `request.auth.uid` with `status == 'completed'` and positive `amountUsd`, and are immutable to non-admins.
6. All document ID path parameters must match `^[a-zA-Z0-9_\-]+$` and stay `<= 128` characters.
7. All `createdAt` and `updatedAt` timestamps must equal `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Privilege Escalation on Signup**: Creating `/users/u1` with `planTier: "student_pro"`, `creditsRemaining: 9999`. -> `PERMISSION_DENIED`
2. **Ghost Field Injection on Profile**: Updating `/users/u1` with `{ displayName: "Alice", isAdmin: true }`. -> `PERMISSION_DENIED`
3. **PII Cross-Tenant Read**: User `u2` reading `/users/u1`. -> `PERMISSION_DENIED`
4. **Unverified Email Spoofing**: Admin email with `email_verified: false` attempting write to `/pricing_plans/free`. -> `PERMISSION_DENIED`
5. **Document Ownership Spoofing**: User `u2` creating `/documents/doc1` with `ownerId: "u1"`. -> `PERMISSION_DENIED`
6. **Unauthorized Export Unlock**: Free-tier user updating `/documents/doc1` setting `unlockedExport: true` without an active order or pro plan. -> `PERMISSION_DENIED`
7. **ID Poisoning**: Creating `/documents/${"a".repeat(200)}` or `/documents/bad$id`. -> `PERMISSION_DENIED`
8. **Blanket List Query Scraping**: User `u2` listing `/documents` without scoping to `ownerId == 'u2'`. -> `PERMISSION_DENIED`
9. **Client Timestamp Forgery**: Creating `/documents/doc1` with backdated `createdAt`. -> `PERMISSION_DENIED`
10. **Non-Admin Pricing Tampering**: Regular user updating `/pricing_plans/student_pro` `priceUsd: 0`. -> `PERMISSION_DENIED`
11. **Order User Spoofing**: User `u2` creating `/orders/ord1` with `userId: "u1"`. -> `PERMISSION_DENIED`
12. **Admin Role Self-Grant**: Regular user creating `/admins/u2`. -> `PERMISSION_DENIED`
