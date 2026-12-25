-- GIKitchen database schema (PostgreSQL 16): the original tables. Later changes are in migrations.js.
-- Running this file drops and recreates every table, so only use it via `npm run seed`.

DROP FUNCTION IF EXISTS record_community_update() CASCADE;
DROP TABLE IF EXISTS push_devices, push_identity;
DROP TABLE IF EXISTS badge_awards, badges, community_updates, review_likes, question_likes, review_replies;
DROP TABLE IF EXISTS schema_migrations, feedback, settings, daily_visits, user_activity,
  reports, made_it, notes, favourites, user_appliances, pantry,
  answers, questions, reviews, recipe_steps, recipe_ingredients, recipes,
  prices, shops, ingredients, users CASCADE;

-- Passwords are hashed with bcrypt inside the database (pgcrypto), which keeps that slow work off the web server.
-- On Supabase pgcrypto lives in the "extensions" schema, hence the search_path.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE OR REPLACE FUNCTION hash_password(pw TEXT) RETURNS TEXT
  LANGUAGE sql VOLATILE SET search_path = public, extensions
  AS $$ SELECT crypt(pw, gen_salt('bf', 10)) $$;

CREATE OR REPLACE FUNCTION password_matches(pw TEXT, hash TEXT) RETURNS BOOLEAN
  LANGUAGE sql STABLE SET search_path = public, extensions
  AS $$ SELECT hash = crypt(pw, hash) $$;

-- "Today" on campus, whatever timezone the database server runs in.
CREATE OR REPLACE FUNCTION campus_today() RETURNS DATE
  LANGUAGE sql STABLE
  AS $$ SELECT (now() AT TIME ZONE 'Asia/Karachi')::date $$;

CREATE TABLE users (
  id            TEXT PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  name          TEXT NOT NULL,
  handle        TEXT NOT NULL UNIQUE,
  hostel        TEXT,
  bio           TEXT,
  sprite        TEXT NOT NULL DEFAULT 'chefhat',
  colour        TEXT NOT NULL DEFAULT '#ffd35c',
  role          TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'moderator')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Reference data. More columns are added in migrations.js.
CREATE TABLE ingredients (
  id   TEXT PRIMARY KEY,
  name TEXT NOT NULL
);

CREATE TABLE shops (
  id   TEXT PRIMARY KEY,
  name TEXT NOT NULL
);

-- Latest known price and stock of an ingredient at a shop (F7).
CREATE TABLE prices (
  ingredient_id TEXT NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
  shop_id       TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  price         INTEGER NOT NULL CHECK (price >= 0),
  in_stock      BOOLEAN NOT NULL DEFAULT TRUE,
  confirmed     DATE NOT NULL DEFAULT campus_today(),
  PRIMARY KEY (ingredient_id, shop_id)
);

CREATE TABLE recipes (
  id          TEXT PRIMARY KEY,
  author_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  meal        TEXT NOT NULL,
  prep        INTEGER NOT NULL CHECK (prep BETWEEN 0 AND 180),
  cook        INTEGER NOT NULL CHECK (cook BETWEEN 0 AND 240),
  servings    INTEGER NOT NULL CHECK (servings BETWEEN 1 AND 12),
  skill       INTEGER NOT NULL DEFAULT 1 CHECK (skill BETWEEN 1 AND 3),
  cleanup     INTEGER NOT NULL DEFAULT 1 CHECK (cleanup BETWEEN 1 AND 3),
  sprite      TEXT NOT NULL DEFAULT 'pot',
  colour      TEXT NOT NULL DEFAULT '#ffe9a8',
  cover       TEXT,
  appliances  TEXT[] NOT NULL DEFAULT '{}',
  utensils    TEXT[] NOT NULL DEFAULT '{}',
  tags        TEXT[] NOT NULL DEFAULT '{}',
  notes       TEXT NOT NULL DEFAULT '',
  status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reason      TEXT,
  created_at  DATE NOT NULL DEFAULT campus_today()
);
CREATE INDEX recipes_status_idx ON recipes(status);
CREATE INDEX recipes_author_idx ON recipes(author_id);

CREATE TABLE recipe_ingredients (
  recipe_id     TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  position      INTEGER NOT NULL,
  ingredient_id TEXT NOT NULL REFERENCES ingredients(id),
  qty           NUMERIC NOT NULL CHECK (qty > 0),
  note          TEXT,
  optional      BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (recipe_id, position)
);

CREATE TABLE recipe_steps (
  recipe_id TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  position  INTEGER NOT NULL,
  text      TEXT NOT NULL,
  tip       TEXT,
  photo     TEXT,
  sprite    TEXT,
  PRIMARY KEY (recipe_id, position)
);

CREATE TABLE reviews (
  id         SERIAL PRIMARY KEY,
  recipe_id  TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  stars      INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 5),
  text       TEXT NOT NULL DEFAULT '',
  made_it    BOOLEAN NOT NULL DEFAULT FALSE,
  photo      TEXT,
  created_at DATE NOT NULL DEFAULT campus_today()
);
CREATE INDEX reviews_recipe_idx ON reviews(recipe_id);

CREATE TABLE questions (
  id         SERIAL PRIMARY KEY,
  recipe_id  TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text       TEXT NOT NULL,
  created_at DATE NOT NULL DEFAULT campus_today()
);

CREATE TABLE answers (
  id          SERIAL PRIMARY KEY,
  question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text        TEXT NOT NULL,
  created_at  DATE NOT NULL DEFAULT campus_today()
);

-- Per-user kitchen (F1, F2)
CREATE TABLE pantry (
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ingredient_id TEXT NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, ingredient_id)
);

CREATE TABLE user_appliances (
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  appliance_id TEXT NOT NULL,
  PRIMARY KEY (user_id, appliance_id)
);

CREATE TABLE favourites (
  user_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipe_id TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, recipe_id)
);

CREATE TABLE notes (
  user_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipe_id TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  text      TEXT NOT NULL,
  PRIMARY KEY (user_id, recipe_id)
);

CREATE TABLE made_it (
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipe_id  TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  created_at DATE NOT NULL DEFAULT campus_today(),
  PRIMARY KEY (user_id, recipe_id)
);

-- Error reports on recipes, and price/stock updates for shops (F7, F9)
CREATE TABLE reports (
  id            SERIAL PRIMARY KEY,
  user_id       TEXT REFERENCES users(id) ON DELETE SET NULL,
  kind          TEXT NOT NULL CHECK (kind IN ('error', 'availability')),
  recipe_id     TEXT REFERENCES recipes(id) ON DELETE CASCADE,
  ingredient_id TEXT REFERENCES ingredients(id) ON DELETE CASCADE,
  shop_id       TEXT REFERENCES shops(id) ON DELETE CASCADE,
  price         INTEGER CHECK (price >= 0),
  in_stock      BOOLEAN,
  text          TEXT,
  status        TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'applied', 'dismissed')),
  created_at    DATE NOT NULL DEFAULT campus_today(),
  CHECK ((kind = 'error' AND recipe_id IS NOT NULL) OR (kind = 'availability' AND ingredient_id IS NOT NULL AND shop_id IS NOT NULL))
);

-- Only the API talks to these tables. Row level security with no policies blocks Supabase's
-- public REST API from reading them; the API connects as the table owner, which is unaffected.
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['users','ingredients','shops','prices','recipes','recipe_ingredients','recipe_steps',
    'reviews','questions','answers','pantry','user_appliances','favourites','notes','made_it','reports'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
  END LOOP;
END $$;
