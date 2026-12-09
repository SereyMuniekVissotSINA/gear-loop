# GearLoop: Testing

## 1. Automated tests

### Backend (Node test runner + Supertest + a real `mongod`)
Run with `cd server && npm test`. Each test file starts a throwaway MongoDB 8.2 server, so tests use a
real database, not mocks. **Result: 28/28 passing.**

| File | Behaviours covered |
|---|---|
| `test/auth.test.js` | Register returns 201 + JWT and stores only a bcrypt hash · non-`.edu` email → 400 with field message · duplicate email → 409 · login success / wrong password → 401 · protected routes → 401 without or with a bad token |
| `test/items.test.js` | **Create → 201 and saved in MongoDB** · create with several photos (first = cover) and serve them without login · edit: add, remove and change the cover photo · more than 5 photos or a fake image (text renamed `.jpg`) → 400 · deleting an item deletes its photos · invalid data → 400 with per-field details and nothing saved · **missing item → 404**, malformed id → 400 · only the owner may update/delete (403) · search + category + sort + hidden unavailable items · invalid `availableOn` → 400 |
| `test/photos.test.js` | Image link: downloads a real image and follows redirects · a web page or missing file is refused · **SSRF protection:** `127.0.0.1`, `localhost`, `169.254.169.254`, `[::1]`, private ranges, other ports, `ftp:`/`file:` and redirects to them → 400 · needs login (401) |
| `test/messages.test.js` | Owner and borrower chat (message trimmed, 201) · unread count in the menu total and on the request, cleared by reading · `?after=` returns only newer messages · empty / over-1000-character messages and a bad `after` → 400 · an outsider gets 404, no login 401 · **emails hidden while pending, shared after approval** (request, both sides, dashboard) · declined request: emails hidden again and new messages → 409 |
| `test/requests.test.js` | Create request → 201 · date/length/own-item validation · approving auto-declines overlapping requests and blocks new overlaps (409) · status transition rules and roles (403/404/409) · delete item while on loan → 409 · only borrower can cancel · availability on a date (inclusive first/last day, pending requests do not block, owner switch) · overdue loan blocks new requests until returned · dashboard counts (lending/borrowing/overdue) · unknown route → JSON 404 |

### Frontend (Angular + Vitest + `HttpTestingController` mock backend)
Run with `cd client && npm test`. **Result: 25/25 passing.**

| File | Behaviours covered |
|---|---|
| `src/app/core/item.service.spec.ts` | **HTTP service test with a mock HTTP backend:** query params for search/filter/sort (and empty ones skipped) · POST multipart with every photo · update sends photo removals and the chosen cover · `photoFromUrl` POSTs the link and returns the image bytes · PATCH availability · 404 error passes through with the server message · network failure (status 0) → friendly message · photo URL building |
| `src/app/core/request.service.spec.ts` | POST request body · PATCH status · which action buttons each role sees · chat: GET conversation, polling with `?after=`, POST message, unread count |
| `src/app/pages/request-detail/request-detail-page.spec.ts` | Lender's view of an overdue loan: "was due to return this 3 days ago", **Email** link to the borrower with a subject, conversation shown, Enter sends a message and clears the box · pending request: no email, Approve/Decline shown |
| `src/app/shared/photo-picker/photo-picker.spec.ts` | Shows saved photos with the first marked as cover · removing a saved photo reports its id for deletion · making a photo the cover moves it first · a pasted link is detected and fetched through the API, and the server's error is shown · plain text is refused without calling the API |
| `src/app/core/images.spec.ts` | Link detection: web links, Google Images result links, image `data:` URLs accepted; plain text, `javascript:`, `file:`, `ftp:` ignored · file names taken from the link |
| `src/app/core/auth.interceptor.spec.ts` | JWT attached as Bearer to API calls · not sent to other hosts · 401 response logs the user out |

## 2. Manual check: main workflow through the live API

Run locally (`npm run db:start`, `npm run seed`, `npm start` in `server/`), with the same HTTP calls the
Angular services make, including `Origin: http://localhost:4200` for CORS. Output recorded on 2026-12-07:

```
400  register with non-.edu email (expect 400)  -> Use your campus (.edu) email address
201  register Riley
201  CREATE item with photo  -> /api/items/<id>/photos/<photoId>
400  create invalid item (expect 400)  -> name,category,maxLoanDays
200  READ search by keyword+category  -> 1 result(s)
404  read missing item (expect 404)  -> Item not found.
403  non-owner edit (expect 403)
200  UPDATE item (owner)  -> Hammock XL ...
400  request too long (expect 400)  -> The owner lends this item for at most 5 days
201  Casey requests item  -> pending
200  Riley dashboard  -> incoming=1
403  Casey -> approved  -> Only the item's owner can mark this request approved.
409  Riley -> returned  -> A pending request cannot be changed to returned.
200  Riley -> approved  -> approved
200  Casey -> picked_up  -> picked_up
200  Riley -> returned  -> returned
204  DELETE item after loan returned
```

**Persistence:** the API process was stopped and restarted; the seeded items and pending requests were still
returned from MongoDB afterwards.

## 3. Manual check in the browser (Angular UI)

Do these in the running app (`http://localhost:4200`) and on the deployed site, and tick each one. Demo
logins after `npm run seed`: `jordan@demo.edu`, `priya@demo.edu`, `sam@demo.edu`, `casey@demo.edu`,
all with password `GearLoop123`.

**Main workflow**
- [ ] Log in as **Sam**. Click **List an item**, fill in the form, drag in 3 photos, click **Make cover** on the second one, then **Save item**. The detail page shows the gallery (1 / 3) starting with the cover; arrows and thumbnails switch photos.
- [ ] Log in as **Casey** in another window: Sam's item card shows the cover photo, and the detail page shows all 3 photos.
- [ ] In another tab, right-click any picture online and choose **Copy image address**. In the item form, click the **Or paste an image link** box and press Ctrl+V: the photo appears by itself. Dragging a picture from another website onto the drop zone also works.
- [ ] Paste `https://www.google.com/` (a page, not a picture): "That link isn't a JPEG, PNG or WebP image" appears.
- [ ] Edit the item: remove one photo and add another. After saving, the gallery shows the new set.
- [ ] Browse: search for the item's name. It appears. Try a category filter and **Sort: Name**.
- [ ] Open the item, then **Edit**. Change the name and save. The new name shows. **Refresh the page (F5)**: the change is still there (it's in MongoDB).
- [ ] In a second browser (or a private window), log in as **Casey**. Open Sam's item, choose dates, then **Send request**. A "Request sent" message appears.
- [ ] As Sam, open **Dashboard**: the request is under Incoming Requests. **Approve** it. It moves to Active Loans as "Awaiting pickup".
- [ ] Click **Mark picked up**, then **Mark returned**. Counts update after each click.
- [ ] My Gear: **Delete** the item and confirm. It disappears.

**Chat and contact (two windows; the chat updates live)**
- [ ] Window 1 as **Sam**, window 2 (private window) as **Casey**. Casey sends a request, then clicks **Chat** on it under Requests → Sent. While the request is pending, the contact box says emails are shared once approved.
- [ ] Both open the same request page. Casey types a message and presses Enter. **Within about 5 seconds it appears in Sam's window without refreshing.** Sam replies; it appears in Casey's window.
- [ ] Before Sam opens it, the **Requests** menu item and the request's **Chat** button show a red unread number. It disappears after reading.
- [ ] Sam approves: both now see each other's email on the request page.
- [ ] Overdue (demo data after `npm run seed`): as **Jordan**, the dashboard shows the Cordless drill set as Overdue with a red **Contact** button. It opens a page saying "Priya Shah was due to return this N days ago" with **Email Priya Shah** and **Send a message**.

**Validation and error handling**
- [ ] Sign up with `someone@gmail.com`: the form shows "Use your campus (.edu) email address" and doesn't submit.
- [ ] List an item with the name blank and max loan 99: messages appear under each field.
- [ ] Try to add a 6th photo, or a `.txt` file renamed to `.jpg`: an error appears under Photos and nothing is uploaded.
- [ ] Request dates longer than the item's max loan: "at most N days" appears under the dates.
- [ ] Visit `/items/64b000000000000000000000`: "This item doesn't exist or has been removed."
- [ ] Visit `/does-not-exist`: the Not found page appears.
- [ ] Send an empty chat message: the Send button stays disabled. Open `/requests/64b000000000000000000000`: "This request doesn't exist, or you're not part of it."
- [ ] **Network error:** stop the API (Ctrl+C in the server terminal), then click Browse. "Can't reach the GearLoop server…" appears with **Try again**. Start the API again and click Try again. Items load.
- [ ] Log out, then visit `/dashboard`: you are sent to the login page.
