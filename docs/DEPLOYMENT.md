# GearLoop: Deploying to Render + MongoDB Atlas

The repo includes a Render Blueprint (`render.yaml`) that creates two services:

| Service | Type | What it runs |
|---|---|---|
| `gearloop-api` | Node web service (`server/`) | Express API, `npm start`, health check `/api/health` |
| `gearloop-web` | Static site (`client/`) | `npm run build` → `dist/client/browser`, with a rewrite so Angular deep links work |

## 1. MongoDB Atlas
1. In Atlas, use your existing free cluster or create one (M0).
2. **Database Access:** create a database user with a strong password (this is not your Atlas login).
3. **Network Access:** add `0.0.0.0/0`. Render's free services have no fixed IP address.
4. **Connect → Drivers:** copy the connection string and add the database name `gearloop` before the `?`:
   `mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/gearloop?retryWrites=true&w=majority`
   URL-encode special characters in the password (for example, `@` becomes `%40`).

## 2. Push to GitHub
Push the `gearloop/` folder as the root of its own repository, so `render.yaml` sits at the repo root.
`.env`, `node_modules/`, the local database and the `mongod` binary are git-ignored. Check with `git status`
that no `.env` file is staged.

## 3. Render
1. **New → Blueprint**, then pick the repository. Render reads `render.yaml`.
2. When asked, paste the Atlas string as **`MONGODB_URI`**. `JWT_SECRET` is generated for you.
3. Deploy. Then check that the service URLs are `https://gearloop-api.onrender.com` and
   `https://gearloop-web.onrender.com`.
   **If Render gave different names**, update:
   - `client/src/environments/environment.prod.ts` → `apiUrl: 'https://<your-api>.onrender.com/api'`
     (commit and push; the static site rebuilds), and
   - the API's `CLIENT_ORIGIN` env var → `https://<your-web>.onrender.com`.
4. Optional demo data: in the API service's **Shell**, run `npm run seed`. You can also run it locally
   with `MONGODB_URI` pointed at Atlas.

## 4. Checklist
- [ ] `https://<api>/api/health` returns `{"status":"ok","db":"connected"}`
- [ ] The production Angular build uses the deployed API URL (`environment.prod.ts`, swapped in by `angular.json` `fileReplacements`)
- [ ] Express allows the deployed frontend (`CLIENT_ORIGIN`)
- [ ] The server listens on Render's `PORT` (`server.js` reads `process.env.PORT`)
- [ ] DB credentials and JWT secret are environment variables only
- [ ] No `.env` in the GitHub repo
- [ ] Main workflow works on the deployed site (see `docs/TESTING.md` §3)

**Note:** free Render services sleep after about 15 minutes idle. The first request afterwards can take
around 50 seconds. If the app shows "Can't reach the GearLoop server", wait a moment and press **Try again**.
