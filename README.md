# GIKitchen

A cozy, pixel-art campus kitchen for GIKI hostelites. Students enter what's in their room, find recipes they can cook now, see where to buy missing items on campus, and share their own recipes with the community.

CS325 Software Engineering · Group 11

## Run the front-end prototype

```bash
cd client
npm install
npm run dev
```

Then open http://localhost:5173.

## What's in the prototype

All data is **sample data**, stored in the browser (localStorage). There is no back end yet.

| Page | Scope features |
|---|---|
| Home: pantry matches, weekly challenge, "I made this!" feed, favourites | F3, F12 |
| What can I cook?: appliances, ingredient autocomplete, cook-now / almost-there, shopping list | F2, F3, F4, F10 |
| Recipe: prep/cook time, portion scaler, cost per serving, utensils, step tips and photos, Effort Index breakdown, nutrition chart, where to buy, private notes, reviews with photos, Q&A, share-to-story card, report an error | F5, F6, F7, F8, F12 |
| Explore: search, tags, meal, appliance, time, effort, budget, vegetarian filters | F11 |
| Share recipe: form with ingredient search, optional step photos, tags, notes, live effort/cost preview | F8 |
| Campus guide: shops, prices, last confirmed date, stock status, availability updates | F7 |
| Me: favourites, my submissions and their moderation status, cooked list, badges, saved pantry | F1, F2, F12 |
| Moderator queue (link in footer): approve, or reject with a reason; reports | F9 |

## Project layout

```
client/
  src/
    pixel/        sprite drawings + <Sprite> renderer (all art is hand-made pixel grids)
    data/         sample ingredients, shops, recipes, users (replace with API calls)
    lib/          recipe logic: matching, Effort Index, cost, nutrition
    state/        app store (localStorage) - becomes REST calls to the Express API
    components/   shared UI (cards, pickers, charts, share card)
    pages/        one file per screen
```

## Next steps

- Express + PostgreSQL API (auth with institute email + JWT, recipes, pantry, reviews, moderation).
- Image uploads to a free storage tier (Cloudinary or Supabase Storage).
- Replace sample shop/price data with real campus data (Data Lead).
- PWA manifest + service worker.
