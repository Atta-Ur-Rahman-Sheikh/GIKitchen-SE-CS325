<div align="center">
  <img src="client/public/og.png" alt="GIKitchen banner: a pixel-art rice cooker wearing a chef's hat" width="840">

  <h1>GIKitchen</h1>
  <p><a href="https://gikitchen.atta-dev.workers.dev/">Open GIKitchen</a></p>
  <p>Recipes for hostel rooms, built around what you actually have.</p>

  <p>
    <img src="https://img.shields.io/badge/React-Vite-ffd35c?style=flat-square&labelColor=3b2a2a&logo=react&logoColor=fff8ec" alt="React and Vite">
    <img src="https://img.shields.io/badge/Express-API-f4a3a8?style=flat-square&labelColor=3b2a2a&logo=express&logoColor=fff8ec" alt="Express">
    <img src="https://img.shields.io/badge/PostgreSQL-16-bfe3b4?style=flat-square&labelColor=3b2a2a&logo=postgresql&logoColor=fff8ec" alt="PostgreSQL 16">
    <img src="https://img.shields.io/badge/Docker-Compose-cfe8f5?style=flat-square&labelColor=3b2a2a&logo=docker&logoColor=fff8ec" alt="Docker Compose">
  </p>
</div>

---

Most recipe sites assume a full kitchen. A hostel room has a rice cooker, an electric kettle if you're lucky, and whatever the campus shop had in stock on Tuesday. GIKitchen starts from that instead.

You tell it which ingredients and appliances you have. It shows what you can cook right now, what you're one ingredient short of, and where on campus to get the missing thing, along with its price, whether it's in stock, and when someone last confirmed that.

It was built for **CS325 Software Engineering** at GIKI by Group 11.

## What it does

**Pantry matching.** Add your ingredients and appliances and get full matches and near matches. Near matches come with a shopping list. Filter by time, budget, effort, appliance, meal type or tag. Guests can build a pantry without an account, and it carries over when they sign up.

**Recipes.** Scale servings, tick off steps as you go, and see prep and cook time, utensils, cost per serving, an effort score and estimated nutrition. You can keep private notes on any recipe.

**Community.** Submit recipes with cover and step photos, post photo reviews, ask questions and reply to reviews. Like other students' questions and reviews. Copy a recipe link or export a story card in one of six pixel-art themes.

**Campus shops.** Browse price and stock reports, suggest corrections, or add an ingredient that's missing from the catalog. New ingredients are usable straight away and stay marked until a moderator checks them.

**Profiles.** Save favourites, track what you've submitted and cooked, customize your public profile and collect badges. The inbox in Me shows new activity on your posts.

**Device alerts.** Sign in and open Me → Notifications → Device alerts → Turn on. Grant permission on each device. On iPhone or iPad, first add the site to your Home Screen and launch it from there. Badges depend on the browser and device. The push message contains only the unread count. Open the inbox to see details.

For existing databases, apply migration 011 before deploying the new Worker. It generates a stable VAPID identity and keeps device subscriptions in PostgreSQL. Keep the private key and subscription records private. The Worker checks for new unread activity once a minute, as does the local Node server. Use HTTPS or localhost. Signing out disconnects the device.

**Moderation.** Moderators review submissions, reports, new ingredients and shop prices. Admins can also manage shops, accounts, site settings and badge rules, and give individual awards.

<details>
<summary>Mapping to the CS325 scope</summary>

<br>

| Screen | Scope features |
| --- | --- |
| Home | F3, F12 |
| Pantry and recipe matches | F2, F3, F4, F10 |
| Recipe detail | F5, F6, F7, F8, F12 |
| Explore | F11 |
| Share and edit recipe | F8 |
| Campus shops | F7 |
| Sign up and log in | F1 |
| Me and public profiles | F1, F2, F12 |
| Moderation and admin | F9 |

</details>

## Running it locally

You'll need **Node.js 22.12 or newer** and Docker (Docker Desktop, or any engine with Compose).

```bash
git clone https://github.com/Atta-Ur-Rahman-Sheikh/GIKitchen-SE-CS325.git
cd GIKitchen-SE-CS325

npm run setup   # install dependencies
npm run db      # start PostgreSQL in Docker
npm run seed    # create the schema and load sample data
npm run dev     # start the client and API
```

The app is at <http://localhost:5173>. The API runs on port 4000 (try [`/api/health`](http://localhost:4000/api/health)) and Postgres on 5433. To change any of the defaults, copy values from [`server/.env.example`](server/.env.example).

> [!WARNING]
> `npm run seed` wipes and rebuilds the configured database. If you have data you want to keep, run `npm run migrate` instead.

### Demo accounts

The seed password is `gikitchen123`. Set `SEED_PASSWORD` before seeding to use something else.

| Email | Role |
| --- | --- |
| `demo@giki.edu.pk` | Student, with a starter pantry |
| `mod@giki.edu.pk` | Moderator: approvals, reports, catalog |
| `admin@giki.edu.pk` | Admin: moderator tools plus shops, users and site settings |

Sign-ups require a GIKI student email. The format is checked, but there is no email verification yet.

### Other commands

| Command | What it does |
| --- | --- |
| `npm test` | Runs the API integration tests against a separate `gikitchen_test` database. Docker needs to be running. |
| `npm run build` | Builds the React app into `client/dist`. |
| `npm start` | Builds, then serves the site and API from one Node process on port 4000. |
| `npm run migrate` | Applies schema migrations and keeps existing data. |
| `npm run db:stop` | Stops the local database container. |

## How it fits together

```mermaid
flowchart LR
    Cook["Browser"] --> Web["React + Vite"]
    Web -->|JSON over /api| API["Express API"]
    API --> DB[("PostgreSQL")]
    API --> Photos["Photo storage"]

    classDef butter fill:#fff3dc,stroke:#3b2a2a,color:#3b2a2a,stroke-width:2px;
    classDef tomato fill:#ffe0d6,stroke:#3b2a2a,color:#3b2a2a,stroke-width:2px;
    classDef matcha fill:#d8f0d0,stroke:#3b2a2a,color:#3b2a2a,stroke-width:2px;
    class Cook,Web butter;
    class API tomato;
    class DB,Photos matcha;
```

On load, the browser pulls recipes, pantry data and the ingredient catalog from `/api/bootstrap`. Pantry matching, effort scores, cost and nutrition are all computed client-side in React, so they update instantly as you change your pantry.

In development, Node serves the API and writes uploaded photos to `server/uploads`. In production, a Cloudflare Worker serves the built frontend and handles API requests, with PostgreSQL and photo storage on Supabase.

### Where things live

| Path | Contents |
| --- | --- |
| [`client/src/pages/`](client/src/pages) | Screens: recipes, pantry, search, sharing, profiles, admin |
| [`client/src/pixel/`](client/src/pixel) | Hand-drawn pixel sprites and the renderer |
| [`client/src/data/`](client/src/data) | Starter recipes and catalog data, shared with the server |
| [`client/src/lib/recipeMath.js`](client/src/lib/recipeMath.js) | Matching, effort index, cost and nutrition |
| [`client/src/state/store.jsx`](client/src/state/store.jsx) | App state and API-backed actions |
| [`server/src/routes/`](server/src/routes) | Auth, recipes, community, catalog and moderation routes |
| [`server/db/`](server/db) | Schema, migrations and demo seed |
| [`server/test/`](server/test) | API integration tests |
| [`wrangler.jsonc`](wrangler.jsonc) | Worker entry point, static assets and scheduled database check |

### API

All paths are relative to `/api`. Signed-in requests send `Authorization: Bearer <token>`.

<details>
<summary>Endpoint list</summary>

<br>

| Endpoint | Purpose |
| --- | --- |
| `GET /health`, `GET /bootstrap` | Database check; initial app data |
| `POST /auth/signup`, `POST /auth/login` | Register or log in, receive a session token |
| `GET/PATCH/DELETE /auth/me`, `PATCH /auth/password` | Manage the current account |
| `GET /users/:handle` | Public profile, active badges and progress |
| `GET /me/notifications`, `PUT /me/notifications/:kind/:id` | Read the inbox and mark a notification as read |
| `PUT /me/notifications/read-all` | Mark the current user's inbox as read. Send the latest displayed `notified_at` as `through` to leave newer alerts unread. |
| `GET/POST /admin/badges`, `PUT/DELETE /admin/badges/:id` | Manage badge definitions, rarity, goals and visibility |
| `PUT/DELETE /admin/badges/:id/awards/:user` | Give or revoke a manual award |
| `PUT/DELETE /recipes/questions/:id/like`, `PUT/DELETE /recipes/reviews/:id/like` | Like or unlike a question or review |
| `POST /recipes/reviews/:rid/replies`, `DELETE /recipes/replies/:id` | Post or remove a reply to a review |
| `PUT /me/pantry`, `PUT /me/appliances` | Update pantry and equipment |
| `PUT/DELETE /me/favourites/:id`, `PUT /me/notes/:id` | Favourites and private notes |
| `POST /recipes`, `PUT/DELETE /recipes/:id` | Submit, edit or delete a recipe |
| `POST /recipes/:id/reviews`, `POST /recipes/:id/questions`, `POST /recipes/questions/:qid/answers` | Review, ask, answer |
| `DELETE /recipes/reviews/:id`, `DELETE /recipes/questions/:id`, `DELETE /recipes/answers/:id` | Remove a review, question or answer |
| `PATCH /recipes/:id/moderation` | Approve a recipe or send it back for changes |
| `POST /reports`, `PATCH /reports/:id` | File a report; resolve one |
| [`/catalog/*`](server/src/routes/catalog.js) | Ingredients, prices, shops, site settings |
| [`/admin/*`](server/src/routes/admin.js) | Analytics, recipe administration, accounts |
| [`/feedback`](server/src/routes/feedback.js) | Send feedback to the team |

</details>

## Deploying

The hosted version runs on **Cloudflare Workers** (site and API) and **Supabase** (PostgreSQL and photos).

1. Create a Supabase project. Copy the **Transaction pooler** connection string (port `6543`), the project URL and the secret key.
2. Put `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY` and a strong `SEED_PASSWORD` in `server/.env.production`, using [`server/.env.example`](server/.env.example) as a guide.
3. Set up the database. On a fresh one, `npm run seed:prod` creates the schema, demo accounts and the photo bucket. On an existing one, run `npm run migrate:prod`.
4. Log in to Cloudflare and add the Worker secrets. Use a long random value for `JWT_SECRET`.

   ```bash
   npx wrangler login
   npx wrangler secret put DATABASE_URL
   npx wrangler secret put JWT_SECRET
   npx wrangler secret put SUPABASE_URL
   npx wrangler secret put SUPABASE_SECRET_KEY
   ```

5. Run `npm run deploy`. Wrangler prints the live URL.

Whenever a release changes the database schema, run `npm run migrate:prod` before deploying.


---

<div align="center">
  <img src="client/public/favicon.svg" width="32" height="32" alt="">
  <br>
  <sub><a href="https://github.com/Atta-Ur-Rahman-Sheikh/GIKitchen-SE-CS325/graphs/contributors">Contributors</a></sub>
</div>
