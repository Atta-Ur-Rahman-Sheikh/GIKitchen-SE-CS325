<div align="center">
  <img src="client/public/og.png" alt="GIKitchen pixel-art banner with the rice-cooker chef mascot" width="840">

  <h1>GIKitchen</h1>
  <p><strong>Hostel recipes for what you have on hand.</strong><br>
  A campus cookbook by GIKI CS325 Software Engineering, Group 11.</p>

  <a href="https://react.dev/"><img src="https://img.shields.io/badge/React-Vite-ffd35c?style=for-the-badge&amp;labelColor=3b2a2a&amp;logo=react&amp;logoColor=fff8ec" alt="React and Vite"></a>
  <a href="https://expressjs.com/"><img src="https://img.shields.io/badge/Express-API-f4a3a8?style=for-the-badge&amp;labelColor=3b2a2a&amp;logo=express&amp;logoColor=fff8ec" alt="Express API"></a>
  <a href="https://www.postgresql.org/"><img src="https://img.shields.io/badge/PostgreSQL-16-bfe3b4?style=for-the-badge&amp;labelColor=3b2a2a&amp;logo=postgresql&amp;logoColor=fff8ec" alt="PostgreSQL 16"></a>
  <a href="https://www.docker.com/"><img src="https://img.shields.io/badge/Docker-Compose-cfe8f5?style=for-the-badge&amp;labelColor=3b2a2a&amp;logo=docker&amp;logoColor=fff8ec" alt="Docker Compose"></a>

  <p>
    <a href="#whats-in-the-kitchen">Features</a> &nbsp;·&nbsp;
    <a href="#quick-start">Quick start</a> &nbsp;·&nbsp;
    <a href="#system-architecture">Architecture</a> &nbsp;·&nbsp;
    <a href="#deployment">Deployment</a>
  </p>
</div>

## What's in the kitchen?

Add the ingredients and appliances in your room to see what you can make now and what you’re missing. If you’re an onion short of pulao, check the campus shops guide for prices, stock, and when someone last checked.

| | What you can do |
| --- | --- |
| 🥫 **Cook from your pantry** | Find full matches and near matches, build a shopping list, or filter recipes by time, budget, effort, appliance, meal, and tags. Guests can keep a pantry on their device and carry it over when they sign up. |
| 🍳 **Follow a recipe** | Scale portions, tick off steps, and check prep and cook time, utensils, cost per serving, the Effort Index, and estimated nutrition. Keep private cooking notes. |
| 📷 **Share what you made** | Submit recipes with cover and step photos, post a review with a photo, ask questions, or export a pixel-art story card in one of six themes. |
| 🛒 **Browse campus shops** | See price and stock reports, suggest updates, or add a missing ingredient. New ingredients can be used immediately and are marked until a moderator checks them. |
| ⭐ **Build your cookbook** | Save favourites, track your submissions and cooked recipes, earn badges, and browse public profiles. |
| 🧑‍🍳 **Moderate the community** | Review submissions, reports, ingredients, and shop prices. Admins can also manage shops, accounts, and site settings. |

<details>
<summary><strong>CS325 scope mapping</strong></summary>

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

## Quick start

Install **Node.js 22.12+** and start **Docker Desktop** or another Docker engine with Compose.

```bash
git clone https://github.com/Atta-Ur-Rahman-Sheikh/GIKitchen-SE-CS325.git
cd GIKitchen-SE-CS325

npm run setup
npm run db
npm run seed
npm run dev
```

Open **[GIKitchen on localhost:5173](http://localhost:5173)**. The API runs on [port 4000](http://localhost:4000/api/health) and PostgreSQL on port `5433`. See [the environment template](server/.env.example) to override local defaults.

> [!IMPORTANT]
> `npm run seed` rebuilds the configured database and loads sample data. For an existing database you want to keep, use `npm run migrate`.

### Local demo accounts

The default seeded password is `gikitchen123`. You can override it with `SEED_PASSWORD` before seeding.

| Account | Explore |
| --- | --- |
| `demo@giki.edu.pk` | Student experience with a starter pantry |
| `mod@giki.edu.pk` | Recipe approvals, reports, and catalog moderation |
| `admin@giki.edu.pk` | Moderator tools plus shop, user, and site management |

New sign-ups use a GIKI student email. The app checks the address format and currently has no email verification.

<details>
<summary><strong>More development commands</strong></summary>

| Command | Purpose |
| --- | --- |
| `npm test` | Run the API integration tests against the separate `gikitchen_test` database. Start Docker first. |
| `npm run build` | Build the React app into `client/dist`. |
| `npm start` | Build and serve the site and API from a single Node process on port `4000`. |
| `npm run migrate` | Apply schema migrations while preserving existing data. |
| `npm run db:stop` | Stop the local database container. |

</details>

## System architecture

```mermaid
flowchart LR
    Cook["Student's browser"] --> Web["React + Vite"]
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

The browser loads recipes, pantry data, and the catalog through `/api/bootstrap`. The React app calculates pantry matches, effort, estimated cost, and nutrition. In development, Node serves the API and stores uploaded photos in `server/uploads`. On Cloudflare, the Worker serves the built frontend and handles API requests, with PostgreSQL and photo storage on Supabase.

<details>
<summary><strong>Expand project structure</strong></summary>

| Path | What's inside |
| --- | --- |
| [`client/src/pages/`](client/src/pages) | Recipe, pantry, search, sharing, profile, and admin screens |
| [`client/src/pixel/`](client/src/pixel) | Hand-drawn pixel sprites and the sprite renderer |
| [`client/src/data/`](client/src/data) | Starter recipes and catalog data shared with the server |
| [`client/src/lib/recipeMath.js`](client/src/lib/recipeMath.js) | Matching, Effort Index, cost, and nutrition calculations |
| [`client/src/state/store.jsx`](client/src/state/store.jsx) | Application state and API-backed actions |
| [`server/src/routes/`](server/src/routes) | Authentication, recipes, community, catalog, and moderation routes |
| [`server/db/`](server/db) | PostgreSQL schema, migrations, and demo seed |
| [`server/test/`](server/test) | API integration tests |
| [`wrangler.jsonc`](wrangler.jsonc) | Worker entry point, static assets, and scheduled database check |

</details>

<details>
<summary><strong>Expand API reference</strong></summary>

Paths below are relative to `/api`. Signed-in requests send `Authorization: Bearer <token>`.

| Endpoint | Purpose |
| --- | --- |
| `GET /health`, `GET /bootstrap` | Check database connectivity and load app data |
| `POST /auth/signup`, `POST /auth/login` | Register or log in and receive a session token |
| `GET/PATCH/DELETE /auth/me`, `PATCH /auth/password` | Manage the current account |
| `GET /users/:handle` | Read a public profile |
| `PUT /me/pantry`, `PUT /me/appliances` | Update pantry items and equipment |
| `PUT/DELETE /me/favourites/:id`, `PUT /me/notes/:id` | Save recipes and private notes |
| `POST /recipes`, `PUT/DELETE /recipes/:id` | Submit, edit, or delete a recipe |
| `POST /recipes/:id/reviews`, `POST /recipes/:id/questions`, `POST /recipes/questions/:qid/answers` | Post or update a review, ask a question, or reply |
| `DELETE /recipes/reviews/:id`, `DELETE /recipes/questions/:id`, `DELETE /recipes/answers/:id` | Remove a review, question, or reply |
| `PATCH /recipes/:id/moderation` | Approve a recipe or send it back for changes |
| `POST /reports`, `PATCH /reports/:id` | Flag recipe issues or report shop changes, and resolve reports |
| [`/catalog/*`](server/src/routes/catalog.js) | Ingredients, prices, shops, and site settings |
| [`/admin/*`](server/src/routes/admin.js) | Analytics, recipe administration, and account management |
| [`/feedback`](server/src/routes/feedback.js) | Send feedback to the project team |

</details>

## Deployment

The hosted setup uses **Cloudflare Workers** for the site and API, and **Supabase** for PostgreSQL and photos.

<details>
<summary><strong>Set up Cloudflare and Supabase</strong></summary>

1. Create a Supabase project. Copy its **Transaction pooler** connection string (port `6543`), project URL, and secret key.
2. Set `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, and a strong `SEED_PASSWORD` in `server/.env.production`. Use [the environment template](server/.env.example) as a reference. For a **fresh database**, `npm run seed:prod` creates the schema, demo accounts, and photo bucket. For an existing database, run `npm run migrate:prod`.
3. Authenticate with Cloudflare and configure the Worker secrets. Use a long, random value for `JWT_SECRET`.

   ```bash
   npx wrangler login
   npx wrangler secret put DATABASE_URL
   npx wrangler secret put JWT_SECRET
   npx wrangler secret put SUPABASE_URL
   npx wrangler secret put SUPABASE_SECRET_KEY
   ```

4. Run `npm run deploy`. Wrangler prints the deployment URL. Run `npm run migrate:prod` before deploying releases that change the database schema.

</details>

---

<div align="center">
  <img src="client/public/favicon.svg" width="36" height="36" alt="">
  <p><strong>GIKI · CS325 Software Engineering · Group 11</strong><br>
  <a href="https://github.com/Atta-Ur-Rahman-Sheikh/GIKitchen-SE-CS325/graphs/contributors">Repository contributors</a></p>
</div>
