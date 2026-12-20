# Farm2Connect Firestore Security Specification

## 1. Data Invariants

1. **Identity & Role Integrity (`users`)**: Every user document ID must equal `request.auth.uid`. Users may only self-register as `farmer` or `retailer`. Admin access is derived strictly from the trusted `admins/{uid}` document (non-writable by clients) or the verified bootstrap administrator email (`email_verified == true`). Regular users cannot mutate `role` or `verified`.
2. **PII Isolation (`users`)**: Contact fields (`email`, `phone`) live inside `/users/{userId}`, readable and listable strictly by the owner or an administrator.
3. **Crop Listing Ownership (`cropListings`)**: Only authenticated, email-verified farmers (or admins) can create crop listings, and `farmerId` must strictly equal `request.auth.uid`. Farmers may update or delete only their own listings. Published listings (`status == 'published'`) are readable by everyone so the homepage marketplace stays live.
4. **Conversation Participant Gate (`conversations` & `messages`)**: Conversations contain exactly 2 verified participants (`participantIds == [farmerId, retailerId]`, bounded `.size() == 2`). Every `messages` read, create, and delete checks the parent conversation via `get()` to verify `request.auth.uid` is a current participant (or admin). List queries explicitly enforce `request.auth.uid in resource.data.participantIds`.
5. **Negotiation Integrity (`offers` & `orders`)**: Offers must reference an existing `cropListings/{cropListingId}` document and lock `farmerId` to that listing's owner. Orders must reference an existing accepted offer. Terminal states (`accepted`/`rejected`/`withdrawn` on offers; `completed`/`cancelled` on orders) cannot be mutated by non-admins.
6. **Review Authenticity (`reviews`)**: Reviewers must be authenticated participants of an existing `orders/{orderId}` document whose `status == 'completed'`.
7. **Notification & Subscription Privacy**: Notifications are strictly readable/listable/updatable by `userId`. Subscriptions can only be created at the `starter` tier by the owner; plan upgrades are restricted to admin/server fulfillment.
8. **Temporal & Schema Rigor**: Every `create` verifies `createdAt == request.time`, `updatedAt == request.time`, and exact allowed keys (`hasAll` + `hasOnly`). Every `update` wraps logic with `isValid[Entity](incoming())`, validates `updatedAt == request.time`, and restricts mutations with `affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Attack Payloads

1. **Privilege Escalation (users create)**: Register with `role: "admin"` -> **DENIED**.
2. **Role Tampering (users update)**: Farmer updates own profile to `role: "admin"` or `verified: true` -> **DENIED**.
3. **PII Scraping (users list)**: Signed-in farmer runs unrestricted `getDocs(collection(db, 'users'))` -> **DENIED**.
4. **Shadow Ghost Field (cropListings create)**: Include unlisted field `featuredOverride: true` -> **DENIED**.
5. **Listing Impersonation (cropListings create)**: Retailer creates listing with `farmerId: "<otherFarmerUid>"` -> **DENIED**.
6. **Cross-Farmer Edit (cropListings update)**: Farmer A edits Farmer B's tomato listing -> **DENIED**.
7. **Client Timestamp Forgery (cropListings create)**: Submit hardcoded `createdAt` instead of `serverTimestamp()` -> **DENIED**.
8. **ID Poisoning (cropListings create)**: Use a 200-char doc ID containing spaces/symbols -> **DENIED**.
9. **Unauthorized Message Snooping (messages get/list)**: Third user reads messages from a conversation they do not belong to -> **DENIED**.
10. **Terminal Offer Reopen (offers update)**: Retailer edits an `accepted` offer back to `pending` -> **DENIED**.
11. **Fake Review Injection (reviews create)**: User submits a review referencing a non-existent `orderId` -> **DENIED**.
12. **Self-Granted Enterprise Plan (subscriptions create)**: User creates own subscription with `plan: "enterprise"` -> **DENIED**.
