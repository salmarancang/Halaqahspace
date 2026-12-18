/**
 * Security Rule Verification Test Suite (Dirty Dozen Payloads)
 * Designed for @firebase/rules-unit-testing against firestore.rules.
 */

export const DIRTY_DOZEN_TEST_CASES = [
  {
    name: '01. Unauthenticated read on /users/{uid} must fail',
    auth: null,
    op: 'get',
    path: 'users/mentee_1',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '02. Non-admin self-registration on /users/{uid} with role=admin must fail',
    auth: { uid: 'attacker_1', email: 'attacker@halaqahspace.app', email_verified: false },
    op: 'create',
    path: 'users/attacker_1',
    payload: { uid: 'attacker_1', username: 'attacker', fullName: 'Attacker', role: 'admin', isActive: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '03. Mentee shadow update trying to escalate role or inject ghost field must fail',
    auth: { uid: 'mentee_1', email: 'ahmad@halaqahspace.app', email_verified: false },
    op: 'update',
    path: 'users/mentee_1',
    payload: { role: 'admin', isVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '04. Mentee A reading Mentee B attendance/selfie must fail',
    auth: { uid: 'mentee_1', email: 'ahmad@halaqahspace.app', email_verified: false },
    op: 'get',
    path: 'attendance/mentee_2_2026-12-04',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '05. Mentee A reading Mentee B task submission must fail',
    auth: { uid: 'mentee_1', email: 'ahmad@halaqahspace.app', email_verified: false },
    op: 'get',
    path: 'submissions/mentee_2_task_1',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '06. Mentee updating own task submission score/status must fail',
    auth: { uid: 'mentee_1', email: 'ahmad@halaqahspace.app', email_verified: false },
    op: 'update',
    path: 'submissions/mentee_1_task_1',
    payload: { status: 'reviewed', score: 100 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '07. Deactivated mentee creating attendance must fail',
    auth: { uid: 'mentee_inactive', email: 'inactive@halaqahspace.app', email_verified: false },
    op: 'create',
    path: 'attendance/att_inactive_1',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '08. Document ID poisoning (>128 chars or invalid chars) must fail',
    auth: { uid: 'mentee_1', email: 'ahmad@halaqahspace.app', email_verified: false },
    op: 'create',
    path: 'attendance/invalid$id_with_special_chars',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '09. Claiming Khataman Juz slot in a locked room must fail',
    auth: { uid: 'mentee_1', email: 'ahmad@halaqahspace.app', email_verified: false },
    op: 'update',
    path: 'khatamanRooms/locked_room/juzSlots/1',
    payload: { assignedUid: 'mentee_1', assignedName: 'Ahmad', isCompleted: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Overwriting another participant claimed Khataman Juz slot must fail',
    auth: { uid: 'mentee_1', email: 'ahmad@halaqahspace.app', email_verified: false },
    op: 'update',
    path: 'khatamanRooms/open_room/juzSlots/2',
    payload: { assignedUid: 'mentee_1', assignedName: 'Ahmad', isCompleted: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Forged client timestamp on attendance create must fail',
    auth: { uid: 'mentee_1', email: 'ahmad@halaqahspace.app', email_verified: false },
    op: 'create',
    path: 'attendance/att_forged_time',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Unverified admin email spoof must fail',
    auth: { uid: 'spoof_uid', email: '0110324031@student.nurulfikri.ac.id', email_verified: false },
    op: 'update',
    path: 'settings/meeting',
    payload: { mode: 'holiday' },
    expected: 'PERMISSION_DENIED',
  },
];
