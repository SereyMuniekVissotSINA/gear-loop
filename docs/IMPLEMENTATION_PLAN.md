# GearLoop: Implementation Plan

GearLoop is a campus equipment-lending app. Students list gear they are willing to lend, other students
search for it and request it for specific dates, and the owner approves or declines. Loans are tracked
through pickup and return, and overdue loans are flagged. This plan follows the approved proposal; the
changes made during implementation are listed in [Section 6](#6-changes-since-the-proposal).

**Stack:** Angular 22 (standalone components, signals, Reactive Forms, Angular Material) · Node.js +
Express 5 · MongoDB (Atlas in production) via Mongoose 9 · JWT + bcrypt authentication.

**Build order (most important first):** auth → item CRUD → browse with search/filters → borrow requests
and status workflow → dashboard. Ratings and email reminders stay stretch goals.

---

## 1. Pages and screens

| Route | Page | Access | Purpose |
|---|---|---|---|
| `/login` | Log in | Logged-out only | Campus email + password |
| `/register` | Sign up | Logged-out only | Create an account (.edu email required) |
| `/items` | Browse Gear | Signed in | Search, filter by category / date, sort, page through cards |
| `/items/:id` | Item detail | Signed in | Photo gallery and details, booked dates, **request form** (borrower) or **manage panel** (owner) |
| `/items/new` | List an Item | Signed in | Create form with up to 5 photos (choose, drag & drop, paste, or an image web link; choose cover) |
| `/items/:id/edit` | Edit Item | Owner only | Same form, pre-filled |
| `/my-gear` | My Gear | Signed in | My listings, pending-request counts, edit/delete |
| `/requests` | Requests | Signed in | Received / Sent requests, status filter, status actions, unread-message badges |
| `/requests/:id` | Request | Owner or borrower | Request details, the other person's contact details once approved, overdue warning, **chat** |
| `/dashboard` | Dashboard | Signed in | Summary cards, incoming requests, active loans |
| `**` | Not found | Anyone | Unknown URLs |

## 2. Features

**Core (all built)**
1. **Authentication:** register/login with a `.edu` email; passwords hashed with bcrypt; JWT sent by an
   Angular HTTP interceptor; route guards on the client; ownership checks on every write on the server.
2. **Item listings (full CRUD):** create with up to 5 photos, browse, view, edit (add/remove photos, change
   the cover), switch availability, delete (blocked while on loan; also deletes the photos).
   Photos can also be added from an image web link: paste it (it is detected automatically), type it
   and press Add, or drag a picture straight from another website.
   Every signed-in user sees an item's photos in a gallery on its detail page, so borrowers know what they
   will get.
3. **Borrow requests and loan tracking:** request with dates and a message; statuses
   `pending → approved | declined → picked_up → returned`; approving one request auto-declines
   overlapping pending requests; overdue = end date passed and not returned.
4. **Search, filter, sort (server-side):** keyword (name + description), category, "available on" date,
   sort by newest or name, pagination.
5. **Dashboard:** counts from a MongoDB aggregation, incoming requests with Approve/Decline, active loans
   in both directions with overdue warnings.
6. **Contact and chat:** every borrow request has a private conversation between the owner and the
   borrower (new messages appear within a few seconds; unread counts show in the menu and on each request).
   Once the owner approves, both sides also see each other's campus email. For an **overdue** loan the
   lender gets a warning with "Email <borrower>" and "Send a message" buttons, and the dashboard shows a
   **Contact** button on that loan.

**Beyond basic CRUD:** in-app chat with live updates (polling) and unread counts, search/filter, status-based workflow with server-enforced transitions, dashboard
aggregation, and ownership-based authorization.

**Stretch (not built):** borrower ratings, email reminders.

## 3. Data model

```mermaid
erDiagram
    USERS ||--o{ ITEMS : owns
    USERS ||--o{ REQUESTS : "borrows (borrowerId)"
    USERS ||--o{ REQUESTS : "lends (ownerId)"
    ITEMS ||--o{ REQUESTS : "is requested in"
    ITEMS ||--o{ PHOTOS : "has (max 5)"
    REQUESTS ||--o{ MESSAGES : "has chat"
    USERS ||--o{ MESSAGES : sends

    USERS {
        ObjectId _id
        string name
        string email "unique, lowercase, must end in .edu"
        string passwordHash "bcrypt, never returned"
        string residence
        date createdAt
    }
    ITEMS {
        ObjectId _id
        ObjectId ownerId FK
        string name "2-80 chars"
        string category "enum"
        string condition "enum"
        string description "max 1000"
        ObjectId[] photoIds "ordered, first = cover, max 5"
        int maxLoanDays "1-30"
        string pickupSpot
        bool isAvailable
        date createdAt
    }
    PHOTOS {
        ObjectId _id
        ObjectId itemId FK
        binary data "max 2 MB"
        string contentType "image/jpeg|png|webp"
        int size
        date createdAt
    }
    REQUESTS {
        ObjectId _id
        ObjectId itemId FK
        ObjectId ownerId FK "copied from item"
        ObjectId borrowerId FK
        date startDate "UTC midnight"
        date endDate ">= startDate"
        string message "max 500"
        string status "pending|approved|declined|picked_up|returned"
        date pickedUpAt
        date returnedAt
        date ownerReadAt "chat read marker"
        date borrowerReadAt "chat read marker"
        date createdAt
    }
    MESSAGES {
        ObjectId _id
        ObjectId requestId FK
        ObjectId senderId FK
        string body "1-1000 chars"
        date createdAt
    }
```

- `ownerId` is stored on each request (as well as on the item) so "requests I received" and the dashboard
  aggregation can filter on one indexed field without a join.
- `isOverdue` is computed, not stored: `status ∈ {approved, picked_up}` and `endDate < today`. It
  never goes stale.
- Photos live in their own `photos` collection, not inside the item, so browsing and search never load
  image bytes. The item keeps the ordered list `photoIds`; the first one is the cover shown on cards.
- Chat: a message from the other person is **unread** if it is newer than my read marker on the request
  (`ownerReadAt` or `borrowerReadAt`); opening the conversation moves the marker to now. Read markers are
  never sent to the client.
- **Who sees an email address:** names and residences are always visible to both sides of a request;
  emails only when the request is approved, picked up or returned. Pending and declined requests keep them
  private, and a declined request's chat is closed (409 on new messages).
- Collections: `users`, `items`, `photos`, `requests` (Mongoose model `BorrowRequest`), `messages`.

**Allowed status changes** (one table in `server/utils/requestStatus.js`; every other change returns
409 Conflict):

| From | To | Who |
|---|---|---|
| pending | approved, declined | owner |
| approved | picked_up | owner or borrower |
| approved | declined | owner (cancel before pickup) |
| picked_up | returned | owner or borrower |

## 3a. How the app decides whether an item is available on a date

*(Added in response to proposal feedback.)*

**Dates are whole calendar days.** A loan from Nov 20 to Nov 22 covers Nov 20, 21 **and** 22 (inclusive).
Dates travel as `YYYY-MM-DD` and are stored as midnight UTC, so a date means the same day for every user and
server.

An item is **not available** on a day (or a range of days) if **any** of these is true:

| # | Rule | Why |
|---|---|---|
| 1 | The owner has switched **Available for lending** off (`isAvailable = false`) | The owner controls their own gear |
| 2 | An **approved** or **picked-up** loan for that item covers any of those days | The item is promised to, or held by, someone |
| 3 | A loan for that item is **overdue** (picked up, end date passed, not returned) | The item hasn't come back, so no new dates can be promised until it is marked returned |

**Pending, declined and returned requests never block dates.** Several students may ask for the same days;
the owner decides. Approving one request automatically declines the pending requests whose dates overlap it.

Two date ranges overlap when each starts on or before the other ends:
`A.start ≤ B.end AND B.start ≤ A.end`. Because days are inclusive, a loan ending Nov 22 and another starting
Nov 22 **do** overlap (no same-day hand-overs).

**One rule, used everywhere.** The rule lives in one function, `blockingLoansFilter(start, end)` in
`server/utils/availability.js`, so every place that asks the question gets the same answer:

| Where | Question asked | Result when blocked |
|---|---|---|
| Browse → "Available on" filter (`GET /api/items?availableOn=2026-11-20`) | Is it free on that single day? | Item left out of the results |
| New borrow request (`POST /api/requests`) | Is it free for start..end? | `409 Conflict` with the reason (overlap or overdue) |
| Owner approves (`PATCH /api/requests/:id`) | Is it still free for start..end? (re-checked in case something changed) | `409 Conflict` |

In the Angular app, the item page lists **Already booked** date ranges and greys those days out in the date
picker. If the item is overdue, the page explains that it can be requested once it's returned. The
server check is the one that counts; the client hints only save the user a failed request.

Example with the tent (max loan 7 days):

```
Riley: approved Dec 13–17      Casey: pending Dec 20–23      today = Dec 8

Available on Dec 12?   yes   (before Riley's loan)
Available on Dec 13?   no    (rule 2: inside Riley's approved loan; first day counts)
Available on Dec 17?   no    (rule 2: last day counts)
Available on Dec 20?   yes   (Casey's request is only pending)
Request Dec 16–19?     409   (overlaps Riley's Dec 13–17)
```

Automated tests: `server/test/requests.test.js`, the two "availability on a date" and "overdue loan"
tests, check the first and last day of a loan, pending requests not blocking, the owner switch, and an
overdue loan blocking new requests until it is returned.

## 4. API routes

All routes are under `/api`. Except register, login, health and photos, every route needs
`Authorization: Bearer <JWT>`. Errors are always `{ "error": { "message", "details?": [{ field, message }] } }`.

| Method | Route | Purpose | Success | Notable errors |
|---|---|---|---|---|
| POST | `/auth/register` | Create account | 201 `{token,user}` | 400 validation, 409 email taken |
| POST | `/auth/login` | Log in | 200 `{token,user}` | 401 wrong credentials |
| GET | `/auth/me` | Current user | 200 | 401 |
| GET | `/items?q&category&availableOn&sort&page&limit` | Browse/search | 200 `{items,total,page,pages}` | 400 bad query |
| GET | `/items/mine` | My listings + pending counts | 200 | |
| GET | `/items/:id` | Item + booked date ranges | 200 | 400 bad id, 404 |
| GET | `/items/:id/photos/:photoId` | Photo bytes (public, cached, for `<img>`) | 200 image | 400 bad id, 404 |
| POST | `/items` | Create (multipart, 0–5 `photos` files) | 201 + `Location` | 400 (incl. not a real image, more than 5), 413 photo over 2 MB |
| PUT | `/items/:id` | Full edit (owner); may add `photos`, `removePhotoIds`, set `coverPhotoId` or `coverNewIndex` | 200 | 400, 403, 404, 413 |
| PATCH | `/items/:id` | Partial edit, e.g. `{isAvailable}` (owner); same photo fields | 200 | 400, 403, 404, 413 |
| POST | `/photos/from-url` | Download an image from a pasted link `{url}` and return its bytes (nothing saved) | 200 image | 400 not a link / not an image / private address, 413 over 10 MB, 422 site error, 504 timeout |
| DELETE | `/items/:id` | Delete (owner, not on loan) and its photos | 204 | 403, 404, 409 on loan |
| GET | `/requests?role=sent\|received&status` | My requests | 200 `{requests}` | 400 |
| POST | `/requests` | Request an item | 201 | 400 dates/length/own item, 404 item, 409 overlap/duplicate |
| PATCH | `/requests/:id` | Change status `{status}` | 200 `{request,autoDeclined}` | 403 wrong role, 404, 409 bad transition / overlap |
| DELETE | `/requests/:id` | Cancel pending (borrower) | 204 | 403, 404, 409 |
| GET | `/requests/unread-count` | Unread chat messages across my requests | 200 `{count}` | |
| GET | `/requests/:id` | One request (owner or borrower), contact details by the rule above | 200 `{request,role}` | 400 bad id, 404 not mine / missing |
| GET | `/requests/:id/messages?after` | Conversation, or only newer messages when polling; marks it read | 200 `{messages}` | 400, 404 |
| POST | `/requests/:id/messages` | Send `{body}` | 201 | 400 empty / over 1000 chars, 404, 409 declined |
| GET | `/dashboard` | Counts, incoming, active loans | 200 | |
| GET | `/health` | Liveness + DB status | 200 / 503 | |

## 5. Angular structure

- `core/`: `AuthService` (session in a signal + localStorage), `authInterceptor` (adds the JWT and logs
  out on 401), `authGuard`/`guestGuard`, `ItemService`, `RequestService`, `DashboardService` (all
  `HttpClient`), `UnreadService` (unread-message badge, checked every 30 s), `NotifyService` (snackbar), `api-errors.ts` (maps HTTP errors to messages and puts
  server field errors on form controls).
- `core/images.ts`: resizes a chosen photo in the browser (longest side 1600 px, JPEG) before upload, so
  phone photos fit under the 2 MB limit.
- `shared/` (reusable): `ItemCard`, `ItemThumb`, `Avatar`, `StatusChip`, `PageState` (loading / empty /
  error + retry), `ConfirmDialog`, `Navbar`, `AuthLayout`, `PhotoPicker` (drag & drop, cover, remove),
  `PhotoGallery` (main image, thumbnails, arrow keys).
- `pages/`: one lazy-loaded component per route. `RequestDetailPage` checks for new messages every 4 s
  (and the request status every 20 s) while the tab is visible, and stops when you leave the page.

## 6. Changes since the proposal

| Area | Proposal | Built | Why |
|---|---|---|---|
| Photo storage | `photoUrl` to a file saved by Multer | Multer in memory; bytes stored in a `photos` collection in MongoDB, served by `GET /items/:id/photos/:photoId` | Render's free disk is wiped on every deploy, so files saved to disk would disappear. Storing photos in MongoDB keeps them. |
| Photos per item | One photo | Up to 5, with a chosen cover photo and a gallery on the detail page | Borrowers can see the item from several angles before they ask for it. The server checks the file bytes really are JPEG/PNG/WebP, not just the file name. |
| Photo from a web link | Not in proposal | `POST /api/photos/from-url`: the API downloads the image, the browser resizes it and adds it like a chosen file | Browsers block reading most other sites' images (CORS), so the server fetches it. Because the server fetches addresses typed by users, it only allows http/https on the standard ports and refuses any host that resolves to a private, local or cloud-metadata address (checked at connect time and after every redirect), so it cannot be used to reach internal machines (SSRF). |
| Contacting the other person | Not in proposal | Chat on each request, emails shared after approval, overdue "Contact" button | Lenders need a way to chase an overdue item, and both sides need to arrange pickup. Polling every few seconds was chosen over WebSockets because it works on Render's free plan without extra setup and is enough for a campus app. |
| Look and feel | Angular Material | Custom Material 3 theme (violet, Inter font, rounded icons), card grid with category colours, split login/sign-up screens | A more modern UI that still uses Angular Material components, so accessibility stays the same. |
| Item edit | `PUT /items/:id` | `PUT` plus `PATCH` for the availability toggle | Toggling availability shouldn't require re-sending the whole form. |
| Item detail screen | Mentioned, not wireframed | New wireframe below | This is where the request form lives. |
| Requests screen | Nav link, not wireframed | New wireframe below | Full list of sent/received requests with filters. |
| Dashboard loans | "Mark returned" only | Approved loans show "Awaiting pickup" + **Mark picked up**; picked-up loans show **Mark returned** | The `picked_up` status from the proposal needs a button. |
| Password hashing | `bcrypt` | `bcryptjs` | Same algorithm, pure JavaScript; no native build step on Windows or Render. |

### New / changed wireframes

**Item detail (`/items/:id`), borrower view**
```
+----------------------------------------------------------------------------+
| GearLoop   Browse  My Gear  Requests  Dashboard      [+ List an item] [Me v]|
+----------------------------------------------------------------------------+
| < Back to Browse                                                           |
| +----------------------+  Camping tent (4-person)                          |
| |                      |  Outdoors · Condition: Good                       |
| |        photo         |  (Available)                                      |
| |                      |  Owner        Jordan Miles · Wiest Hall           |
| +----------------------+  Max loan     7 days                              |
|                           Pickup spot  Wiest Hall lobby                    |
|                           Includes poles, stakes and rain fly...           |
|                           Already booked:  - Dec 17 – Dec 21               |
|                           +--------------------------------------------+   |
|                           | Request to borrow                          |   |
|                           | [ Borrow dates: start – end        (cal) ] |   |
|                           |   Up to 7 days                             |   |
|                           | [ Message to the owner (optional)        ] |   |
|                           | [ Send request ]                           |   |
|                           +--------------------------------------------+   |
+----------------------------------------------------------------------------+
Owner view: the request card is replaced by "Manage your listing":
  [o] Available for lending      [Edit]  [Delete]
```

**Requests (`/requests`)**
```
+----------------------------------------------------------------------------+
| Requests                                                                   |
| [ Received (my gear) | Sent (borrowing) ]        [ Status: All v ]         |
| +------------------------------------------------------------------------+ |
| | Portable projector                                                     | |
| | Requested by Casey Dunn · Dec 10 – Dec 12, 2026 · Pickup: McMindes     | |
| | "Film club screening on Friday."        (Pending)  [Approve] [Decline] | |
| +------------------------------------------------------------------------+ |
| | TI-84 Plus calculator                                                  | |
| | Requested by Jordan Miles · Dec 6 – Dec 9, 2026     (On loan) [Mark returned] |
| +------------------------------------------------------------------------+ |
+----------------------------------------------------------------------------+
Sent tab: pending rows show [Cancel request]; approved rows show [Mark picked up].
```

**Dashboard: active loans table (changed)**
```
| Item                 | Borrower / Lender        | Due    | Status            |                  |
| TI-84 Plus calculator| Borrowed from Priya Shah | Dec 9  | (On loan)         | [Mark returned]  |
| Portable projector   | Lent to Casey Dunn       | Dec 12 | (Awaiting pickup) | [Mark picked up] |
| Cordless drill set   | Lent to Priya Shah       | Dec 3  | (Overdue)         | [Mark returned]  |
```
