# CircularIQ Firestore Security Specification

## 1. Data Invariants
- Every `Company` document belongs to exactly one authenticated, email-verified user (`ownerId == request.auth.uid`).
- Every `PlasticEntry` and `ComplianceItem` subcollection document MUST belong to an existing parent `Company` owned by the same `ownerId` (`request.auth.uid`).
- `ownerId`, `companyId`, and `createdAt` are immutable after document creation.
- `createdAt` and `updatedAt` MUST strictly equal `request.time` (server timestamps only).
- No shadow/unexpected fields are allowed on any create or update operation.
- All document IDs match `^[a-zA-Z0-9_\-]+$` and are bounded to 128 characters.
- No PII (email addresses, phone numbers, home addresses) is stored in Firestore collections; authentication identity stays in Firebase Auth.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. **Unauthenticated read/write**: Signed-out request to `/companies/c1` -> `PERMISSION_DENIED`.
2. **Unverified email write**: Signed-in user with `email_verified: false` creating `/companies/c1` -> `PERMISSION_DENIED`.
3. **Owner spoofing on create**: User A creating `/companies/c1` with `ownerId: "userB"` -> `PERMISSION_DENIED`.
4. **Cross-tenant read/list**: User B listing `/companies` with `where('ownerId', '==', 'userA')` -> `PERMISSION_DENIED`.
5. **Orphan subcollection write**: Creating `/companies/nonexistent/entries/e1` -> `PERMISSION_DENIED`.
6. **Shadow field injection**: Creating `/companies/c1` with extra key `isAdmin: true` -> `PERMISSION_DENIED`.
7. **Owner reassignment on update**: Updating `/companies/c1` changing `ownerId` -> `PERMISSION_DENIED`.
8. **Client timestamp forgery**: Creating `/companies/c1` with fake `createdAt` instead of `request.time` -> `PERMISSION_DENIED`.
9. **ID poisoning**: Document ID longer than 128 chars or containing special chars -> `PERMISSION_DENIED`.
10. **Oversized array / invalid widget key**: Setting `visibleWidgets` with 15 items or invalid widget ID -> `PERMISSION_DENIED`.
11. **Value poisoning on update**: Updating `weightKg` to `-50` or string `"100"` -> `PERMISSION_DENIED`.
12. **Blanket subcollection read**: User B reading `/companies/userA_company/entries/e1` -> `PERMISSION_DENIED`.
