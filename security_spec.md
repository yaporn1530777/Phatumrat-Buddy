# Amphoe Buddy Firestore Security Specification

## 1. Data Invariants
1. **Verified Identity & Phone-Mapped Citizen Auth**: All standard reads/writes require `isSignedIn()`, which permits either `request.auth.token.email_verified == true` (Google Sign-In) or a Firebase `password` account whose synthetic email strictly matches `^tel_[0-9]{9,10}@citizen\\.phatumrat\\.local$`. Admin and officer privileges (`isBootstrappedAdmin()`, `isAdmin()`) strictly mandate `request.auth.token.email_verified == true`.
2. **Owner & Admin Isolation**: Citizens can only read, list, create, and perform bounded updates on their own records (`userId == request.auth.uid`), while Bootstrapped Admins (`yaporn1530777@gmail.com` and UID `tQlX67HvNnR5Jj2dEOAgMM7tEtt1`) and designated District Officers (`isAdmin()`) can review, verify documents, advance queue tickets, manage user roles, and update case/permit statuses.
3. **Self-Role Escalation Prevention**: Users cannot assign themselves `role: 'officer'` on `/users/{userId}` creation or update; only `'citizen'` is allowed for non-admin creation and `role` is immutable by non-admins.
4. **Anonymous Security Tip Privacy**: `/security_tips/{tipId}` forbids storing `userId`, `email`, or reporter PII. Citizens can submit tips with `isAnonymous == true`, and only District Security Officers (`isAdmin()`) can list, read, or update tip statuses.
5. **Relational Integrity on Feedback**: `/feedback/{feedbackId}` validates that the referenced `/queues/{queueId}` exists, belongs to `request.auth.uid`, and is in `'completed'` state.
6. **Temporal Integrity & Terminal State Locking**: `createdAt == request.time` on create, `updatedAt == request.time` on update, and terminal states (`completed`, `cancelled`, `resolved`, `rejected`, `closed`) cannot be mutated by non-admins.
7. **PII Isolation**: User emails, phone numbers, and addresses are isolated in `/users/{userId}/private/contact` readable/writable strictly by the owner or admin.
8. **Monotonic Counter Ticket Sequencing**: `/queue_counters/{counterKey}` contains zero PII and enforces `lastSeq == 1` on create and strict `+1` increment (`incoming().lastSeq == existing().lastSeq + 1`) with immutable `branch`, `counterCode`, and `date` on update by citizens, preventing duplicate or reset ticket numbers.
9. **Public Read for Published District Announcements Only**: `/announcements/{announcementId}` contains zero citizen PII and permits unauthenticated and citizen reads (`get`/`list`) strictly when `status == 'published'`, while `'draft'`/`'archived'` items and all `create`/`update`/`delete` operations remain restricted to `canManageAnnouncements()`.

## 2. The "Dirty Dozen" Adversarial Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Queue Create**: Anonymous client writes to `/queues/q1` without `request.auth` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoofing**: Token with `email: 'yaporn1530777@gmail.com'` and `email_verified: false` attempts admin list on `/queues` -> `PERMISSION_DENIED`.
3. **Privilege Escalation on User Profile**: Citizen creates `/users/{uid}` with `role: 'officer'` -> `PERMISSION_DENIED`.
4. **Owner Spoofing**: Citizen A creates `/queues/q2` with `userId: 'citizen-b'` -> `PERMISSION_DENIED`.
5. **Shadow / Ghost Field Injection**: Citizen creates `/permits/p1` with extra `isApprovedByDirector: true` -> `PERMISSION_DENIED`.
6. **Blanket List Query Scraping**: Citizen A queries `/damrongdhama` without `where('userId', '==', uid)` -> `PERMISSION_DENIED`.
7. **PII Cross-Read**: Citizen A calls `get()` on `/users/citizen-b/private/contact` -> `PERMISSION_DENIED`.
8. **State Shortcutting on Queue**: Citizen updates their own `/queues/q1` `status` from `'waiting'` to `'completed'` or modifies `officerNote` -> `PERMISSION_DENIED`.
9. **Terminal State Mutation**: Citizen tries to modify `/queues/q1` after `status == 'completed'` -> `PERMISSION_DENIED`.
10. **ID Poisoning / Oversized Payload**: Citizen creates `/reminders/invalid$id` or passes a 10KB `title` string -> `PERMISSION_DENIED`.
11. **Anonymous Tip Snooping**: Citizen calls `list` or `get` on `/security_tips` -> `PERMISSION_DENIED`.
12. **Fake Counter Feedback**: Citizen submits `/feedback/f1` referencing another user's `queueId` or a `waiting` queue -> `PERMISSION_DENIED`.
13. **Office Request Status Spoofing**: Citizen creates `/office_requests/o1` with `status: 'approved'` or modifies another citizen's request -> `PERMISSION_DENIED`.
14. **Queue Counter Reset / Jump**: Citizen attempts to update `/queue_counters/{counterKey}` with `lastSeq: 1` (reset) or `lastSeq: existing + 50` or lists `/queue_counters` -> `PERMISSION_DENIED`.
15. **Draft Announcement Snooping / Blanket List**: Unauthenticated visitor or citizen calls `list` on `/announcements` without `where('status', '==', 'published')` or calls `get()` on a `'draft'` announcement -> `PERMISSION_DENIED`.
16. **Unauthorized Announcement Write**: Citizen attempts to create, update, or delete `/announcements/n1` -> `PERMISSION_DENIED`.

