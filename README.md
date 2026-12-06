# GIKitchen

A cozy, pixel-art campus kitchen for GIKI hostelites. Students enter what's in their room, find recipes they can cook now, see where to buy missing items on campus, and share their own recipes with the community.

CS325 Software Engineering · Group 11

## Run it locally

You need Node.js 20+ and Docker Desktop.

```bash
npm run setup   # install everything (root, server, client)
npm run db      # start PostgreSQL in Docker (port 5433)
npm run seed    # create the tables and sample data
npm run dev     # API on :4000 + site on http://localhost:5173
```

Other commands:

| Command | What it does |
|---|---|
| `npm test` | API tests (44) against a separate `gikitchen_test` database |
| `npm run build` | Production build of the site into `client/dist` |
| `npm start` | Build, then serve site + API from one Node process on :4000 |
| `npm run migrate` | Bring an existing database up to date without losing data |
| `npm run db:stop` | Stop the database container |

### Sample accounts

Every seeded account uses the password `gikitchen123` locally (set `SEED_PASSWORD` to change it).

| Email | Role |
|---|---|
| `demo@giki.edu.pk` | Student with a starter pantry |
| `mod@giki.edu.pk` | Moderator (Admin page: analytics, queue, reports, recipes, ingredients, prices) |
| `admin@giki.edu.pk` | Admin (everything above, plus shops, people and site settings) |
| `hamza@`, `ayesha@`, `bilal@`, `sana@`, `usman@`, `zara@giki.edu.pk` | Sample cooks |

New accounts need a `@giki.edu.pk` email. There is no email verification yet (no mail server).

## Features

| Page | Scope features |
|---|---|
| Home: pantry matches, weekly challenge, "I made this!" feed, popular recipes | F3, F12 |
| What can I cook?: appliances, ingredient search, cook-now / almost-there, shopping list | F2, F3, F4, F10 |
| Recipe: times, portion scaler, cost per serving, utensils, step tips and photos, Effort Index, nutrition, where to buy, private notes, reviews with photos (one per person, editable), Q&A, share card, report an error, edit, delete | F5, F6, F7, F8, F12 |
| Explore: search, tags, meal, appliance, time, effort, budget, vegetarian filters | F11 |
| Share / edit recipe: ingredient search, add a missing ingredient, cover and step photos, tags, live effort/cost preview. Edits by the author go back to review | F8 |
| Shops: campus shops, prices, last confirmed date, stock, price updates, add a missing ingredient | F7 |
| Log in / Sign up: GIKI email, password, hostel | F1 |
| Me: profile, favourites, my recipes and their review status, cooked list, 15 badges with progress, chef level, pantry, change password, delete account | F1, F2, F12 |
| Public profiles (`/u/:handle`, from any name or avatar): recipes shared, cooked, reviews, answers, badges. Served by `GET /api/users/:handle` | F12 |
| Admin (moderators and admins): analytics, review queue, reports, all recipes (publish, take down, edit, delete), ingredients (check new ones, edit nutrition and prices, merge duplicates), shop prices. Admins also manage shops, people (roles, suspend, reset password, delete) and site settings (challenge, announcement, tags, meal types, categories, hostels) | F9 |

Guests can browse and keep a pantry on their device; it carries over when they sign up.

Any signed-in student can add an ingredient that isn't listed (up to 15 a day). It can be used straight away and shows a "new" tag until a moderator checks it.

## How it fits together

```
client/            React 18 + Vite single-page app
  src/pixel/       hand-made pixel sprites and the <Sprite> renderer
  src/data/        reference data (ingredients, shops, appliances), shared with the server
  src/lib/         api.js (fetch wrapper), recipe maths (matching, Effort Index, cost, nutrition)
  src/state/       store.jsx: loads everything from GET /api/bootstrap, sends changes to the API
  src/pages/       one file per screen
server/            Express 5 API
  db/schema.sql    PostgreSQL schema (passwords hashed with bcrypt inside the database, via pgcrypto)
  db/seed.js       sample users, recipes, reviews, prices
  db/migrations.js schema changes, applied in order by seed.js and `npm run migrate`
  src/routes/      auth, bootstrap, me, recipes, reports, catalog, admin
  src/index.js     Node entry point
  src/worker.js    Cloudflare Workers entry point
  test/            end-to-end API tests (node:test)
wrangler.jsonc     Cloudflare deployment config
```

API (all under `/api`, JSON, `Authorization: Bearer <token>` when logged in):

| Endpoint | Purpose |
|---|---|
| `GET /health` | Database check |
| `POST /auth/signup`, `POST /auth/login` | Create account / log in, returns a 7-day token |
| `GET /auth/me`, `PATCH /auth/me`, `DELETE /auth/me` | Current user, edit profile, delete account |
| `PATCH /auth/password` | Change password |
| `GET /bootstrap` | Everything the site needs: recipes, reviews, Q&A, prices, and your own data |
| `PUT /me/pantry`, `PUT /me/appliances`, `PUT/DELETE /me/favourites/:id`, `PUT /me/notes/:id` | Your kitchen |
| `POST /recipes`, `PUT /recipes/:id`, `DELETE /recipes/:id` | Submit (goes to review) / edit / delete your recipe |
| `PATCH /recipes/:id/moderation` | Moderators: approve or send back |
| `POST /recipes/:id/reviews`, `POST /recipes/:id/questions`, `POST /recipes/questions/:qid/answers` | Reviews (posting again updates yours) and Q&A |
| `DELETE /recipes/reviews/:id`, `/questions/:id`, `/answers/:id` | Remove your post (moderators: any) |
| `POST /catalog/ingredients` | Add a missing ingredient |
| `PATCH`, `DELETE /catalog/ingredients/:id`, `POST …/approve`, `POST …/merge` | Moderators: manage ingredients |
| `PUT /catalog/prices`, `DELETE /catalog/prices/:ing/:shop` | Moderators: shop prices |
| `POST`, `PATCH`, `DELETE /catalog/shops/:id`, `PUT /catalog/shops/order` | Admins: shops |
| `PUT`, `DELETE /catalog/settings/:key` | Admins: challenge, announcement, tags, meal types, categories, hostels |
| `GET /admin/stats`, `GET /admin/recipes` | Moderators: analytics, all recipes |
| `GET /admin/users`, `PATCH /admin/users/:id`, `POST /admin/users/:id/password`, `DELETE /admin/users/:id` | Admins: people |
| `POST /reports`, `PATCH /reports/:id` | Report errors or price changes / moderators resolve |

## Deploy (Cloudflare + Supabase, free)

The live site runs as one Cloudflare Worker: the built React app is served as static files, `/api/*` runs the Express API. Data lives in a free Supabase project (PostgreSQL + Storage for photos). A daily cron in the Worker pings the database so Supabase never pauses it for inactivity.

One-time setup:

1. **Supabase**: create a project. From *Connect*, copy the **Transaction pooler** connection string (port 6543). From *Project Settings > API Keys*, copy the project URL and a **secret** key.
2. Put them in `server/.env.production` (see `server/.env.example`), with a strong `SEED_PASSWORD`, then run `npm run seed:prod`. This creates the tables, demo accounts and the public `photos` bucket.
3. **Cloudflare**: `npx wrangler login`, then set the secrets:
   ```bash
   npx wrangler secret put DATABASE_URL
   npx wrangler secret put JWT_SECRET          # any long random string
   npx wrangler secret put SUPABASE_URL
   npx wrangler secret put SUPABASE_SECRET_KEY
   ```
4. `npm run deploy`. Wrangler prints the site's `*.workers.dev` address.

After that, `npm run deploy` publishes each new version. When a version changes the database, run `npm run migrate:prod` first: it applies new migrations to the live database without touching existing data, and makes sure `admin@giki.edu.pk` exists (password: your `SEED_PASSWORD`).
