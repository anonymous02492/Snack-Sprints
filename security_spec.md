# Snack Sprint — Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. A `Room` document ID must match `^[A-Z0-9]{6}$` and equal `data.code`.
2. `Room.memberIds` is strictly bounded to `<= 4` unique UID strings; listing all rooms globally is denied (`allow list: if false`).
3. Only the room host (`existing().hostId == request.auth.uid`) may change `trackId`, `fillWithAi`, start the race (`lobby -> countdown`), finalize standings (`racing -> results`), return to lobby (`results -> lobby`), or remove another player.
4. A non-host member may only claim host when `request.time > existing().hostLastSeenAt + duration.value(25, 's')`.
5. Every `RoomPlayer` document must belong to an existing parent `Room`, match `playerId == request.auth.uid` on create, and store zero PII (no email, phone, or address).
6. Joining a room (`/rooms/{roomCode}/players/{playerId}` create + `/rooms/{roomCode}.memberIds` update) must occur atomically (`getAfter()`).
7. Once a player's `finished` flag is `true` for a race, the player cannot un-finish or overwrite `finishTimeMs` (only the host resetting the room back to `lobby` may reset player race fields).
8. `RaceResult` documents under `/rooms/{roomCode}/results/{resultId}` are strictly immutable once created (no update or delete).
9. All write timestamps (`createdAt`, `updatedAt`, `lastSeenAt`, `hostLastSeenAt`) must equal `request.time`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated Room Create**: No auth token attempting `POST /rooms/ABC123`. → DENIED.
2. **Unverified Email Write**: Auth token with `email_verified: false` creating a room. → DENIED.
3. **Room Code Poisoning**: Creating `/rooms/A-HUGE-1500-CHAR-ID...`. → DENIED (`isValidRoomCode`).
4. **Shadow Field Injection**: Adding `isAdmin: true` or `bonusCoins: 9999` to a `Room` or `RoomPlayer` write. → DENIED (`hasOnly`).
5. **Identity Spoofing**: Creating `/rooms/ABC123/players/victimUid` as `attackerUid`. → DENIED (`playerId == request.auth.uid`).
6. **Non-Host Settings Tamper**: Guest changing `trackId` or `fillWithAi`. → DENIED.
7. **Premature Host Hijack**: Guest claiming `hostId` while host's `hostLastSeenAt` is fresh (`< 25s`). → DENIED.
8. **Over-Capacity Join**: 5th player attempting to join a room where `memberIds.size() == 4`. → DENIED.
9. **Room Directory Scraping**: Executing a `list` query on `/rooms`. → DENIED (`allow list: if false`).
10. **Non-Member Player List Scraping**: Non-member running `list` on `/rooms/ABC123/players`. → DENIED.
11. **Finish-Time Tampering**: Already-finished player updating `finishTimeMs` from `25000` to `1200`. → DENIED.
12. **Client Timestamp Forgery / Result Rewrite**: Setting `updatedAt` to a past timestamp or updating an immutable `/results/race_1` document. → DENIED.
