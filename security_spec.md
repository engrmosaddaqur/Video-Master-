# VIDEO MASTER Security Specification (Phase 0)

## 1. Data Invariants
1. **User Identity Isolation**: Only an authenticated, email-verified user (`request.auth.uid == userId && request.auth.token.email_verified == true`) can create, read, or update their `/users/{userId}` or `/users/{userId}/private/{docId}` documents.
2. **PII Separation**: Email addresses are stored solely in `/users/{userId}/private/account` and never in `/users/{userId}` or `/projects/{projectId}`.
3. **Project Ownership**: Every `/projects/{projectId}` document MUST store `ownerId == request.auth.uid` on creation, and `ownerId` + `id` + `createdAt` are strictly immutable on update.
4. **No Client-Delegated Queries**: `allow list` on `/projects` explicitly requires `resource.data.ownerId == request.auth.uid`, guaranteeing server-side query isolation.
5. **Bounded Payloads & Strict Timestamps**: Every string has explicit `.size()` bounds, `createdAt`/`updatedAt` must equal `request.time`, and document IDs must match `^[a-zA-Z0-9_\\-]+$`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Fail with PERMISSION_DENIED)
1. **Unauthenticated read/write** to `/projects/p1` (`request.auth == null`).
2. **Unverified email write** (`email_verified: false`) attempting to create `/projects/p1`.
3. **Identity spoofing create** where `ownerId: "victim_uid"` differs from `request.auth.uid`.
4. **Ghost/shadow field injection** adding `isAdmin: true` or `role: "admin"` to `/users/{uid}` or `/projects/{id}`.
5. **ID poisoning create** using a 500-char or special-character `{projectId}` (`"../admin"` or `"a".repeat(200)`).
6. **Cross-user project read** (`get` or `list`) without matching `ownerId == request.auth.uid`.
7. **PII snooping** attempting `get` on `/users/victim_uid/private/account`.
8. **Immutable field mutation** trying to change `ownerId`, `id`, or `createdAt` during an `update`.
9. **Client timestamp forgery** passing a backdated `createdAt` or `updatedAt` instead of `request.time`.
10. **Oversized Denial-of-Wallet string** (`name` > 120 chars or `templateId` > 128 chars).
11. **Invalid aspect ratio enum** (`aspectRatio: "99:1"`).
12. **Unconstrained clipCount/durationSec** (`durationSec: 999999` or `clipCount: -5` or string type).
