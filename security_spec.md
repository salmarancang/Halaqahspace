# Security Specification — HalaqahSpace

## 1. Data Invariants
1. **Strict Account Isolation**: Only authenticated active users (`users/{uid}`) or the Super Admin may interact with HalaqahSpace data. Public self-registration is forbidden; only the Admin can create `/users/{uid}` records for mentees.
2. **PII & Private Record Isolation**: A mentee can read (`get`/`list`) only their own `/users/{uid}`, `/attendance`, `/mutabaah`, `/submissions`, `/gameScores`, and `/activityLogs` documents where `uid == request.auth.uid`. Cross-user reads of private data or selfie photos are strictly denied.
3. **Admin-Only Governance**: Only the verified Super Admin can modify `/settings/meeting`, grade or modify `/submissions` status/score/feedback, edit/delete `/attendance` records, publish `/games`, or read all participants' records.
4. **Khataman Lobby Integrity**: Authenticated users may read shared `/khatamanRooms` and `/khatamanRooms/{roomId}/juzSlots` to track group progress, but cannot claim a slot when the parent room has `isLocked == true`, nor overwrite another participant's already-claimed Juz slot.
5. **Temporal & Schema Integrity**: Every write validates exact key allowlists (`hasAll` + `hasOnly`), field types, string/array bounds, ID regex (`^[a-zA-Z0-9_\-]+$`), immutable fields (`uid`, `createdAt`, `creatorUid`), and server timestamps (`request.time`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Read/Write**: Anonymous caller attempts `get` on `/users/u1` or `/attendance/a1` -> `PERMISSION_DENIED`.
2. **Self-Registration Privilege Escalation**: Non-admin user attempts `create` on `/users/{ownUid}` with `{ role: 'admin', isActive: true }` -> `PERMISSION_DENIED`.
3. **Ghost Field Injection (Shadow Update)**: Mentee updates `/users/{ownUid}` adding `{ isVerified: true, role: 'admin' }` -> `PERMISSION_DENIED`.
4. **Cross-User Selfie Snooping**: Mentee A queries `/attendance` with `where('uid', '==', 'menteeB')` or `get` `/attendance/menteeB_record` -> `PERMISSION_DENIED`.
5. **Cross-User Task Snooping**: Mentee A attempts `get` on `/submissions/menteeB_task` -> `PERMISSION_DENIED`.
6. **Self-Grading Task Bypass**: Mentee updates their own `/submissions/{id}` setting `{ status: 'reviewed', score: 100 }` -> `PERMISSION_DENIED`.
7. **Deactivated Account Write**: User with `isActive: false` in `/users/{uid}` attempts to create `/attendance` or `/mutabaah` -> `PERMISSION_DENIED`.
8. **ID Poisoning**: Caller attempts `create` on `/attendance/{2000-char-id}` or `/khatamanRooms/bad$id` -> `PERMISSION_DENIED`.
9. **Khataman Locked Room Bypass**: Mentee attempts to claim an empty `juzSlot` inside a room whose parent `/khatamanRooms/{roomId}` has `isLocked == true` -> `PERMISSION_DENIED`.
10. **Khataman Slot Hijack**: Mentee A attempts to overwrite `juzSlots/1` where `assignedUid == 'menteeB'` -> `PERMISSION_DENIED`.
11. **Timestamp Forgery**: Mentee creates `/attendance` with backdated client `createdAt` instead of `serverTimestamp()` -> `PERMISSION_DENIED`.
12. **Email Spoofing Admin Bypass**: User with unverified token (`email_verified: false`) claims Admin email -> `PERMISSION_DENIED`.
