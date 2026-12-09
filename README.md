# GearLoop

**Borrow it. Lend it. Bring it back.**

GearLoop is a campus equipment-lending app built with the MEAN stack (MongoDB, Express, Angular, Node.js).
Students list gear they are willing to lend, such as tents, calculators, cameras or tools. Other students
search for it and request it for specific dates. Owners approve or decline, and each loan is tracked through
pickup, return and overdue.

## Features

**Accounts and security**
- Sign up and log in with a campus `.edu` email. Passwords are hashed with bcrypt; sessions use JSON Web
  Tokens (JWT).
- Angular route guards keep signed-out users out of private pages; the API checks ownership on every change
  (only an item's owner can edit or delete it, approve its requests, and so on).

**Item listings (full CRUD)**
- Create, view, edit and delete items with a name, category, condition, description, maximum loan length and
  pickup spot.
- Up to **5 photos per item**: choose files, drag and drop, paste an image, or paste an image web link.
  Photos are resized in the browser, checked on the server (real JPEG, PNG or WebP only) and stored in MongoDB.
  The owner picks the cover photo; every user sees a photo gallery on the item page.
- Owners can mark an item unavailable without deleting it. An item cannot be deleted while it is on loan.

**Borrow requests and loans**
- Request an item for a date range with an optional message. The range cannot exceed the owner's maximum
  loan length.
- Status workflow enforced by the server: `pending → approved / declined → picked_up → returned`.
  Approving one request automatically declines overlapping pending requests.
- **Availability by date:** an item is unavailable on a date if an approved or picked-up loan covers that
  date (first and last day included), or if a loan is overdue and not yet returned. Pending requests do not
  block dates. (Details: [implementation plan, section 3a](docs/IMPLEMENTATION_PLAN.md).)
- Overdue loans are flagged automatically once the end date has passed.

**Contact and chat**
- Every borrow request has a private **chat** between the owner and the borrower. New messages appear
  within a few seconds without refreshing, and unread counts show as badges in the menu and on each request.
- Once a request is approved, both people can see each other's campus **email** (hidden while pending
  or declined).
- For an **overdue** loan, the lender sees a warning with **Email** and **Send a message** buttons, and the
  dashboard shows a red **Contact** button on that loan.

**Search and dashboard**
- Browse with keyword search, category filter, "available on" date filter, sorting and pagination (all done
  by the API).
- Dashboard with counts (lending, borrowing, pending, overdue), incoming requests with Approve/Decline, and
  active loans in both directions.

**User experience**
- Loading, empty and error states on every page, including a friendly message and **Try again** button when
  the server can't be reached.
- Form validation shown under each field, both in the browser and from the server.
- Accessible Angular Material components, keyboard support and a responsive layout.

## Tech stack

| Part | Technology |
|---|---|
| Frontend | Angular 22 (standalone components, signals, Reactive Forms), Angular Material 3 |
| Backend | Node.js, Express 5, express-validator, Multer, Helmet, CORS |
| Database | MongoDB with Mongoose (MongoDB Atlas in production) |
| Auth | bcryptjs, jsonwebtoken (JWT) |
| Tests | Node test runner + Supertest (API), Vitest + `HttpTestingController` (Angular) |
| Hosting | Render (API web service + static site), MongoDB Atlas |

## Project structure

```
gearloop/
├── server/                 Express API
│   ├── config/             Database connection
│   ├── controllers/        Route handlers (auth, items, requests, dashboard)
│   ├── middleware/         Auth (JWT), validation, uploads, error handling
│   ├── models/             Mongoose models: User, Item, Photo, BorrowRequest, Message
│   ├── routes/             API routes under /api
│   ├── utils/              Availability rule, status transitions, image checks
│   ├── scripts/            Local database, demo data, import-file generator
│   ├── data/import/        Demo data as JSON for importing into MongoDB
│   └── test/               API tests
├── client/                 Angular app
│   └── src/app/
│       ├── core/           Services, models, auth interceptor and guards
│       ├── shared/         Reusable components (cards, photo picker, gallery, ...)
│       └── pages/          One component per page
├── docs/                   Implementation plan, testing, deployment
└── render.yaml             Render Blueprint for deployment
```

## Setup

### Requirements
- **Node.js 22.22 or newer** (24 or 26 also work) and npm.
- A database, either:
  - **MongoDB Atlas** (a free cluster is enough), or
  - **nothing to install:** the project can start a local MongoDB server for you (see option B).

### 1. Install

```bash
git clone https://github.com/SereyMuniekVissotSINA/gear-loop.git
cd gear-loop

cd server
npm install
cd ../client
npm install
```

### 2. Configure the server

```bash
cd server
cp .env.example .env
```

Open `server/.env` and fill in the values described in
[Environment variables](#environment-variables). Never commit this file; it is already in `.gitignore`.

### 3. Run

**Option A: MongoDB Atlas.** Set `MONGODB_URI` in `server/.env` to your Atlas connection string (with
`/gearloop` as the database name). In Atlas, allow your IP address under **Network Access**. Then use two
terminals:

```bash
# Terminal 1: API
cd server
npm run dev            # http://localhost:3000/api/health

# Terminal 2: Angular
cd client
npm start              # http://localhost:4200
```

**Option B: local MongoDB (no install).** Keep the default `MONGODB_URI=mongodb://127.0.0.1:27017/gearloop`
and use three terminals:

```bash
# Terminal 1: database (keep it open)
cd server
npm run db:start       # downloads MongoDB the first time; data is kept in server/.local-mongodb/

# Terminal 2: API
cd server
npm run seed           # optional: demo users, items and requests
npm run dev

# Terminal 3: Angular
cd client
npm start
```

Open **http://localhost:4200**. The API health check at http://localhost:3000/api/health should report
`"db": "connected"`.

### Demo data

- `npm run seed` creates four demo accounts (`jordan@demo.edu`, `priya@demo.edu`, `sam@demo.edu`,
  `casey@demo.edu`) with sample items and requests. The demo password is set in `server/scripts/seed.js`
  and printed when the script finishes. Running it again replaces only the demo accounts' data.
- To load the same demo data into Atlas without the script, run `npm run data:generate` in `server/`.
  It writes `users.json`, `items.json` and `requests.json` to `server/data/import/`; import them with MongoDB
  Compass (collections `users`, `items`, `requests`).
- All accounts are regular users; there is no admin role. To try the full workflow, log in as two different
  users in two browser windows (one lends, one borrows).

## Environment variables

### Server (`server/.env` locally, the host's settings in production)

| Name | Required | Example | Purpose |
|---|---|---|---|
| `MONGODB_URI` | Yes | `mongodb://127.0.0.1:27017/gearloop` | Database connection string. In production, your Atlas `mongodb+srv://` string ending in `/gearloop`. |
| `JWT_SECRET` | Yes | *(a long random string)* | Signs login tokens. Use a different value in each environment and keep it private. |
| `JWT_EXPIRES_IN` | No | `7d` | How long a login lasts (default `7d`). |
| `PORT` | No | `3000` | Port the API listens on (default `3000`). Hosts such as Render set it automatically. |
| `CLIENT_ORIGIN` | No | `http://localhost:4200` | Frontend address(es) allowed by CORS, comma-separated (default `http://localhost:4200`). In production, the deployed Angular site's URL. |
| `LOCAL_MONGODB_PORT` | No | `27017` | Port for `npm run db:start` only. |

### Client (Angular environment files)

The Angular app has no `.env`; the API address is set at build time:

| File | Used by | `apiUrl` |
|---|---|---|
| `client/src/environments/environment.ts` | `npm start` (development) | `http://localhost:3000/api` |
| `client/src/environments/environment.prod.ts` | `npm run build` (production) | The deployed API, e.g. `https://gear-loop-api.onrender.com/api` |

## Tests

```bash
# API: 28 integration tests against a real, temporary MongoDB server (your data is not touched)
cd server
npm test

# Angular: 25 tests, including HTTP service tests with a mock backend (HttpTestingController)
cd client
npm test

# Production build check
cd client
npm run build
```

What the tests cover, plus the manual checks for the main workflow, validation and error handling, is listed
in [docs/TESTING.md](docs/TESTING.md).

## API overview

All routes are under `/api`. Everything except register, login, health and photo images requires an
`Authorization: Bearer <token>` header. Errors always have the shape
`{ "error": { "message", "details": [{ "field", "message" }] } }`.

| Area | Routes |
|---|---|
| Auth | `POST /auth/register`, `POST /auth/login`, `GET /auth/me` |
| Items | `GET /items`, `GET /items/mine`, `GET /items/:id`, `POST /items`, `PUT /items/:id`, `PATCH /items/:id`, `DELETE /items/:id` |
| Photos | `GET /items/:id/photos/:photoId`, `POST /photos/from-url` |
| Requests | `GET /requests`, `GET /requests/:id`, `POST /requests`, `PATCH /requests/:id`, `DELETE /requests/:id` |
| Chat | `GET /requests/:id/messages`, `POST /requests/:id/messages`, `GET /requests/unread-count` |
| Other | `GET /dashboard`, `GET /health` |

The full table with status codes is in [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md#4-api-routes).

## Deployment

The app deploys to **Render** with a **MongoDB Atlas** database:

- **API:** Render web service, root directory `server`, build `npm ci`, start `npm start`, health check
  `/api/health`. Set `MONGODB_URI`, `JWT_SECRET` and `CLIENT_ORIGIN` in Render's environment settings.
- **Frontend:** Render static site, root directory `client`, build `npm ci && npm run build`, publish
  directory `dist/client/browser`, with a rewrite from `/*` to `/index.html`.
- **Atlas:** allow access from Render under **Network Access** (`0.0.0.0/0` on the free plan).

`render.yaml` sets up both services in one step (Render → New → Blueprint). Step-by-step instructions are in
[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Documentation

- [Implementation plan](docs/IMPLEMENTATION_PLAN.md): pages, features, data model, availability rule, API
  routes, Angular structure, changes since the proposal and wireframes
- [Testing](docs/TESTING.md): automated tests and manual checklists
- [Deployment](docs/DEPLOYMENT.md): Render and MongoDB Atlas setup
