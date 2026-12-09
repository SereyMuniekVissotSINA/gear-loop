# GearLoop

**Borrow it. Lend it. Bring it back.** A MEAN-stack campus equipment-lending app: students list gear,
others search and request it for specific dates, owners approve or decline, and loans are tracked through
pickup, return and overdue.

- `server/`: Node.js + Express 5 REST API, MongoDB via Mongoose, JWT auth, Multer photo uploads (up to 5 photos per item, from files or image web links, stored in MongoDB)
- `client/`: Angular 22 (standalone components, signals, Reactive Forms, Angular Material)
- `docs/`: [implementation plan](docs/IMPLEMENTATION_PLAN.md) (pages, features, data model, routes,
  wireframes) · [testing](docs/TESTING.md) · [deployment](docs/DEPLOYMENT.md)
- `render.yaml`: Render Blueprint for the API and the static Angular site

## Run locally

Requires Node.js 22.22+ / 24.15+ / 26+. No MongoDB install is needed: the server runs a local `mongod`.

```bash
# Terminal 1: database (keep open)
cd server
npm install
cp .env.example .env        # then set JWT_SECRET to any long random string
npm run db:start            # MongoDB at mongodb://127.0.0.1:27017, data kept in .local-mongodb/

# Terminal 2: API
cd server
npm run seed                # optional demo users/items (password: GearLoop123)
npm run dev                 # http://localhost:3000/api/health

# Terminal 3: Angular
cd client
npm install
npm start                   # http://localhost:4200
```

Demo logins after seeding: `jordan@demo.edu`, `priya@demo.edu`, `sam@demo.edu`, `casey@demo.edu`, all with
password `GearLoop123`.

To use Atlas locally instead, set `MONGODB_URI` in `server/.env` to your Atlas connection string and skip
`npm run db:start`.

## Tests

```bash
cd server && npm test       # 26 API integration tests against a real throwaway mongod
cd client && npm test       # 22 Angular tests (HttpTestingController mock backend)
```

## Environment variables (server)

| Name | Example | Purpose |
|---|---|---|
| `MONGODB_URI` | `mongodb://127.0.0.1:27017/gearloop` | Database connection (Atlas in production) |
| `JWT_SECRET` | long random string | Signs login tokens |
| `JWT_EXPIRES_IN` | `7d` | Token lifetime |
| `PORT` | `3000` | Set by the host in production |
| `CLIENT_ORIGIN` | `http://localhost:4200` | Comma-separated origins allowed by CORS |
