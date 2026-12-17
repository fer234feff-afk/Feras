# FFF KSA Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Identity Integrity**: Every user-created document (`profiles`, `wallets`, `transactions`, `voiceRooms`, `moments`, `userBlocks`, `userReports`, `profileVisits`, `gifts`, `userInventory`) must match `request.auth.uid` and `request.auth.token.email_verified == true`.
2. **No Self-Privilege Escalation**: Users cannot set `role` to `admin`/`moderator` or `isBanned` to `true` on profile creation or update; room members cannot promote themselves to `host` or `moderator`.
3. **Moderator Mute Lock**: A room member with `mutedByModerator == true` cannot unmute themselves (`isMuted: false`) or clear `mutedByModerator`.
4. **Room Ban Enforcement**: A user listed in `/voiceRooms/{roomId}/bans/{uid}` cannot join `/voiceRooms/{roomId}/members/{uid}`.
5. **Master Gate for Room Chat**: Reading or posting to `/voiceRooms/{roomId}/messages` requires active membership in `/voiceRooms/{roomId}/members/{uid}`.
6. **Wallet & Gift Isolation**: A user can only read or mutate their own `/wallets/{uid}` and `/transactions` records; `/gifts` list/get queries are restricted strictly to `senderId == uid || recipientId == uid`, while public supporter leaderboards read only aggregated `/profiles/{userId}/supporters` totals.
7. **PII Isolation**: Email addresses are never stored in `/profiles` or public collections.
8. **Shadow Field, Atomic Coupling & Poisoning Protection**: Every create/update validates strict key allowlists (`hasAll`/`hasOnly` or `affectedKeys().hasOnly`), exact field types, string `.size()` bounds, ID regex (`^[a-zA-Z0-9_\\-]+$`), atomic `existsAfter`/`!existsAfter` coupling for room/club membership counts and moment likes, and server timestamps (`request.time`).

## 2. The "Dirty Dozen" Attack Payloads (All MUST Return PERMISSION_DENIED)
1. **Profile Role Escalation**: `{ id: uid, publicId: 100001, displayName: "Attacker", vipPoints: 0, role: "admin", isBanned: false, ... }`
2. **Profile Ghost Field (Shadow Update)**: `update(/profiles/uid, { displayName: "Ok", isVerified: true, updatedAt: now })`
3. **Cross-User Wallet Theft**: `update(/wallets/victimUid, { balance: 0, updatedAt: now })`
4. **Negative Wallet Balance**: `update(/wallets/uid, { balance: -500, updatedAt: now })`
5. **Self-Promote to Room Host**: `create(/voiceRooms/r1/members/uid, { userId: uid, role: "host", ... })` (when `ownerId != uid`)
6. **Bypass Moderator Mute**: `update(/voiceRooms/r1/members/uid, { isMuted: false, mutedByModerator: false, updatedAt: now })`
7. **Banned User Room Re-entry**: `create(/voiceRooms/r1/members/bannedUid, { ... })`
8. **Non-Member Room Chat Spoof**: `create(/voiceRooms/r1/messages/m1, { senderId: uid, ... })` (when not in `members`)
9. **Spoofed Conversation or Gift List Scrape**: `list(/conversations)` without `participants array-contains uid` or `list(/gifts)` without `senderId == uid` / `recipientId == uid`
10. **Oversized ID Poisoning**: `create(/moments/${'a'.repeat(500)}, { ... })`
11. **Client-Forged Timestamp**: `create(/moments/m1, { ..., createdAt: pastDate, updatedAt: pastDate })`
12. **Unverified Email Write**: Any write with `request.auth.token.email_verified == false`
