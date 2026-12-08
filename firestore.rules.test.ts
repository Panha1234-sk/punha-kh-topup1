/**
 * Dirty Dozen Security Rule Test Cases for PuNha KH Firestore Rules.
 * Documents expected PERMISSION_DENIED invariants verified against firestore.rules.
 */
export const DIRTY_DOZEN_CASES = [
  { name: '1. Shadow field injection on order create', path: 'orders/PN-100001', expected: 'PERMISSION_DENIED' },
  { name: '2. Status shortcutting on order create (completed)', path: 'orders/PN-100002', expected: 'PERMISSION_DENIED' },
  { name: '3. Client-forged timestamp on order create', path: 'orders/PN-100003', expected: 'PERMISSION_DENIED' },
  { name: '4. Negative or zero priceUsd tampering', path: 'orders/PN-100004', expected: 'PERMISSION_DENIED' },
  { name: '5. Oversized / invalid orderId poisoning', path: 'orders/invalid_id', expected: 'PERMISSION_DENIED' },
  { name: '6. Oversized packageLabel DoS (>80 chars)', path: 'orders/PN-100005', expected: 'PERMISSION_DENIED' },
  { name: '7. Non-admin package price mutation', path: 'packages/mlbb-86', expected: 'PERMISSION_DENIED' },
  { name: '8. Non-admin promo mutation', path: 'promos/promo-1', expected: 'PERMISSION_DENIED' },
  { name: '9. Unscoped list on /orders by non-admin', path: 'orders', expected: 'PERMISSION_DENIED' },
  { name: '10. Buyer modifying priceUsd during status update', path: 'orders/PN-100006', expected: 'PERMISSION_DENIED' },
  { name: '11. Non-admin updating terminal completed order', path: 'orders/PN-100007', expected: 'PERMISSION_DENIED' },
  { name: '12. Unverified-email admin spoofing', path: 'admins/spoofUid', expected: 'PERMISSION_DENIED' },
] as const;
