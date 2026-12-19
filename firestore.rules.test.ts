/**
 * Verification specification for the "Dirty Dozen" adversarial payloads
 * against firestore.rules. Run with @firebase/rules-unit-testing when a
 * Firestore Emulator is available in your CI / local Firebase CLI environment.
 */
export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Unauthenticated room create', expect: 'PERMISSION_DENIED' },
  { id: 2, name: 'Unverified email room create', expect: 'PERMISSION_DENIED' },
  { id: 3, name: '1500-char room code poisoning', expect: 'PERMISSION_DENIED' },
  { id: 4, name: 'Shadow field (isAdmin: true) injection on Room', expect: 'PERMISSION_DENIED' },
  { id: 5, name: 'Player identity spoofing (victimUid != auth.uid)', expect: 'PERMISSION_DENIED' },
  { id: 6, name: 'Non-host trackId/fillWithAi tamper', expect: 'PERMISSION_DENIED' },
  { id: 7, name: 'Premature host hijack (< 25s stale)', expect: 'PERMISSION_DENIED' },
  { id: 8, name: '5th player over-capacity join (memberIds.size == 4)', expect: 'PERMISSION_DENIED' },
  { id: 9, name: 'Global /rooms directory list scraping', expect: 'PERMISSION_DENIED' },
  { id: 10, name: 'Non-member list on /rooms/{code}/players', expect: 'PERMISSION_DENIED' },
  { id: 11, name: 'Finished player overwriting finishTimeMs', expect: 'PERMISSION_DENIED' },
  { id: 12, name: 'Forged updatedAt timestamp or /results mutation', expect: 'PERMISSION_DENIED' },
] as const;
