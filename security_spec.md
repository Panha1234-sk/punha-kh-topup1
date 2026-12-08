# Security Specification — PuNha KH

## 1. Data Invariants
- `packages/{packageId}` and `promos/{promoId}` are publicly readable catalog items; only verified Admins (`isAdmin()`) may create, update, or delete them.
- `settings/{settingId}` stores public storefront KHQR merchant info; only Admins may write, and `list` is restricted to Admins.
- `orders/{orderId}` contains no PII (no email, phone, or physical address).
  - On `create`: `orderId` must match `{orderId}` (`^PN-[0-9]{6}$`), `status` must start as `'pending_payment'`, `createdAt == request.time`, `updatedAt == request.time`, `priceUsd > 0`, `priceKhr > 0`, and `ownerUid` must equal `request.auth.uid` (when authenticated) or `'guest'` (when unauthenticated).
  - On `list`: restricted strictly to Admins or authenticated verified owners (`resource.data.ownerUid == request.auth.uid`) to prevent scraping.
  - On `get`: allowed for single exact-ID lookup (`isValidId(orderId)`), Admin, or verified owner.
  - On `update`: Admins can update `status`, `adminNote`, and `updatedAt`; verified owners (or the checkout session transitioning `pending_payment` -> `verifying` with a valid `paymentRef`) can ONLY transition `pending_payment` to `verifying` while keeping all immutable fields unchanged. Terminal states (`completed`, `cancelled`) cannot be modified by non-admins.
  - On `delete`: Admins only.
- `admins/{uid}`: never self-assigned; only existing/bootstrapped Admins may create/update/delete admin records.

## 2. Dirty Dozen Attack Payloads (Expected: PERMISSION_DENIED)
1. Shadow field injection on order create (`{ ...validOrder, isAdmin: true }`).
2. Status shortcutting on order create (`{ ...validOrder, status: 'completed' }`).
3. Client-forged timestamp on order create (`createdAt: '2026-01-01T00:00:00Z'` instead of server timestamp).
4. Negative or zero price tampering (`priceUsd: -5` or `priceUsd: 0`).
5. Oversized ID poisoning (`orderId` > 128 chars or invalid regex).
6. Oversized string DoS (`packageLabel` 10,000 chars).
7. Non-admin writing to `/packages/{packageId}`.
8. Non-admin writing to `/promos/{promoId}`.
9. Non-admin listing all `/orders` without `ownerUid == request.auth.uid`.
10. Buyer updating `priceUsd` or `userId` during status transition.
11. Updating a terminal `completed` order as a non-admin.
12. Unverified-email spoofed admin token (`email_verified: false`).
