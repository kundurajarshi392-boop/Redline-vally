# Redline Valley Phase 4 Security Spec

## 1. Data Invariants
1. `users/{userId}` contains player email and full save state; only `request.auth.uid == userId` with verified email (`request.auth.token.email_verified == true`) can read or write it. Listing `/users` is strictly denied (`allow list: if false;`).
2. `users/{userId}.createdAt` is immutable after creation (`incoming().createdAt == existing().createdAt`) and timestamps must equal `request.time`.
3. `leaderboard/{userId}` stores zero PII (`uid`, `displayName`, `racerId`, `carId`, `carName`, `pi`, `bestLapMs`, `wins`, `racesCompleted`, `updatedAt`). Only the verified owner (`request.auth.uid == userId`) can create or update their own entry, with strict type/range bounds (`bestLapMs >= 10000 && bestLapMs <= 600000`, `pi >= 100 && pi <= 999`, `tokens >= 0 && tokens <= 5000000`).
4. All document IDs match `^[a-zA-Z0-9_\-]+$` and are bounded `<= 128` chars.
5. No JSON-stringified save blobs or unbounded arrays (`ownedCarIds.size() <= 20`, `collectedTokenIds.size() <= 50`, `ownedFurnitureIds.size() <= 30`).

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. Unauthenticated read on `/users/{uid}` -> `PERMISSION_DENIED`
2. Authenticated read by User B on `/users/{userA}` -> `PERMISSION_DENIED`
3. List query on `/users` -> `PERMISSION_DENIED`
4. Create `/users/{uid}` with `email_verified == false` -> `PERMISSION_DENIED`
5. Create `/users/{uid}` with spoofed `uid: "other-uid"` -> `PERMISSION_DENIED`
6. Create `/users/{uid}` with extra ghost field `isAdmin: true` -> `PERMISSION_DENIED`
7. Update `/users/{uid}` mutating `createdAt` or `uid` -> `PERMISSION_DENIED`
8. Update `/users/{uid}` with negative `tokens: -50` or `tokens: 999999999` -> `PERMISSION_DENIED`
9. Create `/leaderboard/{uid}` with `bestLapMs: 1` (impossible cheat lap) -> `PERMISSION_DENIED`
10. Update `/leaderboard/{userA}` as User B -> `PERMISSION_DENIED`
11. Inject 5KB string into `displayName` -> `PERMISSION_DENIED`
12. Create `/users/{uid}` with `ownedCarIds` > 20 items -> `PERMISSION_DENIED`
