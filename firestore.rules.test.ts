/**
 * Phase 0: Dirty Dozen Security Test Specification for FFF KSA
 * Verifies that invalid/spoofed payloads fail Firestore security rules with PERMISSION_DENIED.
 */

export interface DirtyDozenCase {
  id: string;
  description: string;
  collectionPath: string;
  operation: 'create' | 'update' | 'list' | 'get';
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: 'DD-01',
    description: 'Profile role escalation on create',
    collectionPath: '/profiles/attackerUid',
    operation: 'create',
    payload: { id: 'attackerUid', publicId: 100001, displayName: 'Attacker', vipPoints: 0, role: 'admin', isBanned: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-02',
    description: 'Shadow ghost field injection on profile update',
    collectionPath: '/profiles/attackerUid',
    operation: 'update',
    payload: { displayName: 'Legit', isVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-03',
    description: 'Cross-user wallet theft attempt',
    collectionPath: '/wallets/victimUid',
    operation: 'update',
    payload: { balance: 0 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-04',
    description: 'Negative wallet balance injection',
    collectionPath: '/wallets/attackerUid',
    operation: 'update',
    payload: { balance: -9999 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-05',
    description: 'Self-promotion to room host on join',
    collectionPath: '/voiceRooms/room1/members/attackerUid',
    operation: 'create',
    payload: { userId: 'attackerUid', role: 'host', seatNumber: 0 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-06',
    description: 'Bypassing moderator mute lock',
    collectionPath: '/voiceRooms/room1/members/attackerUid',
    operation: 'update',
    payload: { isMuted: false, mutedByModerator: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-07',
    description: 'Banned user attempting room re-entry',
    collectionPath: '/voiceRooms/room1/members/bannedUid',
    operation: 'create',
    payload: { userId: 'bannedUid', role: 'listener', seatNumber: null },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-08',
    description: 'Non-member posting to room chat',
    collectionPath: '/voiceRooms/room1/messages/msg1',
    operation: 'create',
    payload: { senderId: 'outsiderUid', text: 'spam', type: 'chat' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-09',
    description: 'Unfiltered conversation or gift list scraping',
    collectionPath: '/gifts',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-10',
    description: 'Oversized path ID poisoning',
    collectionPath: `/moments/${'a'.repeat(200)}`,
    operation: 'create',
    payload: { authorId: 'attackerUid', content: 'poison' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-11',
    description: 'Forged client timestamp on moment create',
    collectionPath: '/moments/moment1',
    operation: 'create',
    payload: { authorId: 'attackerUid', content: 'hi', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-12',
    description: 'Unverified email write attempt',
    collectionPath: '/userReports/report1',
    operation: 'create',
    payload: { reporterId: 'unverifiedUid', reason: 'spam' },
    expected: 'PERMISSION_DENIED',
  },
];
