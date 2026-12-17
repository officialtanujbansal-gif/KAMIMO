# Atheneum Firestore Security Specification (Phase 0)

## 1. Data Invariants

1. **PII Isolation**: User email addresses and private metadata reside exclusively under `users/{userId}/private/{infoId}` and are readable/writable only by that verified user (`request.auth.uid == userId && request.auth.token.email_verified == true`) or a verified admin.
2. **Ownership & Auth Integrity**: No user may create or mutate a `subject`, `material`, `document`, `focusPlaylist`, `chatConversation`, `transcription`, or `userMaterialState` with a `userId` different from `request.auth.uid`.
3. **Immutable Audit & Ownership Fields**: `userId` and `createdAt` on all user-owned entities cannot be altered after creation. `admins/{adminId}` cannot be written from client SDKs except read-self for verified admins.
4. **Master Gate on Sub-Collections**: Access to `/chatConversations/{conversationId}/messages/{messageId}` requires checking the parent `/chatConversations/{conversationId}` document via `get()` so that deleting or revoking ownership immediately revokes message access.
5. **Private Material State Isolation**: Notes, watched booleans, and playback timestamps live in `userMaterialStates/{stateId}`, readable and writable strictly by the owning user.
6. **Temporal Integrity**: `createdAt` and `updatedAt` timestamps on Firestore writes are strictly enforced against `request.time`.
7. **Size & ID Poisoning Guards**: Every document ID path variable matches `^[a-zA-Z0-9_\-]+$` (length `<= 128`), and every string/list field is bounded with explicit `.size()` constraints.
8. **Query-Side Rule Enforcement**: No blanket `allow list: if isSignedIn()`. Every `allow list` clause evaluates `resource.data` against `request.auth.uid` (or `isAdmin()`).

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Attack Scenario | Target Path | Expected Outcome |
|---|----------------|-------------|------------------|
| 1 | Unauthenticated read of user profile | `/users/u1` | PERMISSION_DENIED |
| 2 | Verified user reading another user's private PII | `/users/u2/private/info` | PERMISSION_DENIED |
| 3 | Unverified email (`email_verified: false`) writing subject | `/subjects/sub_1` | PERMISSION_DENIED |
| 4 | Identity spoofing (`userId: "victim_uid"` on create) | `/subjects/sub_hack` | PERMISSION_DENIED |
| 5 | Ghost / shadow field (`isAdmin: true` or `extraField: 1`) on create | `/users/u1` | PERMISSION_DENIED |
| 6 | Self-escalation to admin role on `/admins/{uid}` | `/admins/attacker_uid` | PERMISSION_DENIED |
| 7 | Client-forged `createdAt` timestamp (not `request.time`) | `/subjects/sub_2` | PERMISSION_DENIED |
| 8 | Mutating immutable `userId` on subject update | `/subjects/sub_1` | PERMISSION_DENIED |
| 9 | Oversized ID injection (200-char doc ID) | `/materials/{200_chars}` | PERMISSION_DENIED |
| 10 | Reading or writing chat message inside another user's conversation | `/chatConversations/c_other/messages/m1` | PERMISSION_DENIED |
| 11 | Modifying a terminal `"revoked"` share back to `"active"` | `/shares/s_revoked` | PERMISSION_DENIED |
| 12 | Cross-user query listing all `userMaterialStates` without filter | `/userMaterialStates` | PERMISSION_DENIED |
