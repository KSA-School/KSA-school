# Security Specification & Dirty Dozen Audit

## Data Invariants
1. Only a verified administrator (`h2097909@gmail.com` with `email_verified == true` or UID present in `/admins/{uid}`) may create, update, or delete `galleryImages`, `directoryEntries`, or `contacts`.
2. Every `GalleryImage` document must contain only `['name', 'dataUrl', 'createdAt', 'uploadedBy']`, with `dataUrl.size() <= 750000`, `uploadedBy == request.auth.uid`, and `createdAt == request.time`.
3. Every `DirectoryEntry` document must validate `className` against `['শিক্ষক', 'প্লে', 'নার্সারী', 'প্রথম', 'দ্বিতীয়', 'তৃতীয়', 'চতুর্থ', 'পঞ্চম']`, enforce string size bounds, keep `createdAt` and `createdBy` immutable on update, and require atomic creation/existence of `/contacts/{entryId}` when `approved == true`.
4. Private family fields (`fatherName`, `motherName`) and unapproved entries exist only in `/directoryEntries/{entryId}` and are strictly readable only by admins.
5. Approved contact entries live in `/contacts/{contactId}` without `fatherName`/`motherName` and may only be created, updated, or deleted by admins.
6. Document IDs must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.

## Dirty Dozen Adversarial Payloads
1. Unauthenticated `create` on `/galleryImages/img-1`.
2. Non-admin authenticated `create` on `/directoryEntries/entry-1`.
3. Unverified email spoof (`email: "h2097909@gmail.com"`, `email_verified: false`) writing to `/contacts/c-1`.
4. Shadow field injection (`isVerified: true`) on `/directoryEntries/entry-1`.
5. Identity spoofing (`createdBy: "other-uid"`) on `/directoryEntries/entry-1`.
6. Client-forged timestamp (`createdAt: "2020-01-01"`) instead of `request.time`.
7. Oversized `dataUrl` (`> 750000` chars) on `/galleryImages/img-2`.
8. Invalid `className` (`"অজানা"`) on `/directoryEntries/entry-2`.
9. Malicious long document ID (`> 128` chars or special characters) on `get`/`create`.
10. Non-admin `list` or `get` on `/directoryEntries` attempting to read `fatherName`/`motherName`.
11. Modifying immutable `createdBy` or `createdAt` during an `update` on `/directoryEntries/entry-1`.
12. Approving `/directoryEntries/entry-1` (`approved: true`) without atomically ensuring `/contacts/entry-1` exists.
