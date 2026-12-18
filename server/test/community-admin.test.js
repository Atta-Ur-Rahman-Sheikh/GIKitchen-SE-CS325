// Student-added ingredients, editing and deleting your own posts, account settings, and the admin tools.
// Run: npm test   (needs the Docker database: npm run db)
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
const { createApp } = await import('../src/app.js');
const { closeDb } = await import('../src/db.js');
const { seed } = await import('../db/seed.js');
const { config } = await import('../src/config.js');
const UPLOAD_DIR = await (await import('../src/images.js')).uploadDir();

let server;
let base;
const tokens = {};

async function call(method, url, { body, as } = {}) {
  const headers = { 'content-type': 'application/json' };
  if (as) headers.authorization = `Bearer ${tokens[as] || as}`;
  const res = await fetch(base + url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}
const login = (email, password = config.seedPassword) => call('POST', '/api/auth/login', { body: { email, password } });
const boot = async (as) => (await call('GET', '/api/bootstrap', { as })).data;
const ingredient = async (id) => (await boot()).catalog.ingredients.find((i) => i.id === id);

const recipe = (over = {}) => ({
  title: 'Paneer Toast', meal: 'Snack', prep: 2, cook: 5, servings: 1, appliances: ['sandwichmaker'], tags: ['quick'],
  ingredients: [{ id: 'bread', qty: 2 }], steps: [{ text: 'Toast it.' }], ...over,
});

before(async () => {
  await seed({ quiet: true });
  server = createApp({ serveFiles: { uploads: UPLOAD_DIR } }).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
  for (const who of ['demo', 'mod', 'hamza', 'admin', 'sana']) tokens[who] = (await login(`${who}@giki.edu.pk`)).data.token;
});

after(async () => {
  server?.close();
  await closeDb();
});

describe('managed badges', () => {
  const basePath = '/api/admin/badges';
  const admin = (method, path = '', body) => call(method, basePath + path, { as: 'admin', body });
  const badge = { name: 'Taste tester', desc: 'Helped test recipes', rarity: 'Epic', sprite: 'medal', stat: 'manual', goal: 1, active: true };
  const profile = async () => (await call('GET', '/api/users/' + (await boot()).users.demo.handle)).data.stats;
  const awards = async () => (await call('GET', '/api/me/notifications', { as: 'demo' })).data.filter((n) => n.kind === 'badges');

  test('only admins manage badges and invalid definitions are rejected', async () => {
    const originals = (await admin('GET')).data.badges;
    assert.equal(originals.length, 15);
    for (const b of originals) assert.equal((await admin('PUT', '/' + b.id, b)).status, 200, b.name);
    for (const as of [undefined, 'demo', 'mod']) {
      for (const [method, path] of [['GET',''], ['POST',''], ['PUT','/first'], ['PUT','/first/awards/demo'], ['DELETE','/first']]) {
        assert.equal((await call(method, basePath + path, { as, body: method === 'GET' ? undefined : badge })).status, as ? 403 : 401);
      }
    }
    for (const patch of [{ name: ' ' }, { sprite: 'fake' }, { rarity: 'fake' }, { goal: 0 }, { goal: 1.5 }, { stat: 'bogus' }]) {
      assert.equal((await admin('POST', '', { ...badge, ...patch })).status, 400);
    }
  });

  test('award, notify, hide, restore, revoke, update goal and delete', async () => {
    const { badgeProgress } = await import('../../client/src/data/meta.js');
    const { status, data } = await admin('POST', '', badge);
    assert.equal(status, 201);
    const path = '/' + data.id;
    const award = path + '/awards/demo';
    const check = async () => badgeProgress(await profile()).find((b) => b.id === data.id);
    assert.equal((await check()).earned, false);
    assert.equal((await admin('POST', '', { ...badge, name: '  TASTE tester ' })).status, 409);
    assert.equal((await admin('PUT', path + '/awards/absent')).status, 400);
    const concurrent = await Promise.all([admin('PUT', award), admin('PUT', award)]);
    assert.deepEqual(concurrent.map((r) => r.status).sort(), [200, 400]);
    assert.deepEqual((await admin('GET')).data.badges.find((b) => b.id === data.id).recipients, ['demo']);
    assert.equal((await check()).earned, true);
    assert.equal((await awards()).length, 1);
    const mark = '/api/me/notifications/badges/' + (await awards())[0].id;
    assert.equal((await call('PUT', mark, { as: 'mod' })).status, 404);
    assert.equal((await call('PUT', '/api/me/notifications/read-all', { as: 'demo' })).status, 200);
    assert.equal((await awards())[0].read, true);
    assert.equal((await call('PUT', mark, { as: 'demo' })).status, 200);
    assert.equal((await awards())[0].read, true);
    await admin('PUT', path, { ...badge, active: false });
    assert.equal(await check(), undefined);
    assert.deepEqual(await awards(), []);
    await admin('PUT', path, { ...badge, rarity: 'Legendary' });
    assert.equal((await check()).rarity, 'Legendary');
    assert.equal((await check()).earned, true);
    await admin('DELETE', award);
    assert.equal((await check()).earned, false);
    assert.deepEqual(await awards(), []);
    await admin('PUT', path, { ...badge, stat: 'reviews', goal: 2 });
    const stats = await profile();
    const earned = (reviews) => badgeProgress({ ...stats, reviews }).find((b) => b.id === data.id).earned;
    assert.equal(earned(1), false);
    assert.equal(earned(2), true);
    await admin('PUT', award);
    assert.equal((await admin('DELETE', path)).status, 200);
    assert.equal(await check(), undefined);
    assert.deepEqual(await awards(), []);
  });
});

describe('students add ingredients', () => {
  test('a student adds an ingredient with a shop price; it is usable at once and marked new', async () => {
    const res = await call('POST', '/api/catalog/ingredients', {
      as: 'demo', body: { name: 'Paneer', category: 'Dairy & eggs', unit: 'g', sprite: 'cheese', packQty: 200, shop: 'store', price: 350 },
    });
    assert.equal(res.status, 201);
    assert.equal(res.data.ingredient.id, 'paneer');
    assert.equal(res.data.ingredient.status, 'new');
    assert.equal(res.data.ingredient.addedBy, 'demo');
    assert.equal(res.data.ingredient.grams, 1); // fixed for grams
    const data = await boot();
    assert.ok(data.catalog.prices.some((p) => p.ingredient === 'paneer' && p.shop === 'store' && p.price === 350));

    const created = await call('POST', '/api/recipes', { as: 'demo', body: recipe({ ingredients: [{ id: 'bread', qty: 2 }, { id: 'paneer', qty: 50 }] }) });
    assert.equal(created.status, 201);
    const pantry = await call('PUT', '/api/me/pantry', { as: 'demo', body: { items: ['paneer', 'egg'] } });
    assert.deepEqual(pantry.data.items, ['paneer', 'egg']);
  });

  test('near-duplicate names, unknown categories and guests are turned away', async () => {
    const dup = await call('POST', '/api/catalog/ingredients', { as: 'hamza', body: { name: 'eggs', category: 'Dairy & eggs', unit: 'pc' } });
    assert.equal(dup.status, 409);
    assert.match(dup.data.error, /Egg/);
    const cat = await call('POST', '/api/catalog/ingredients', { as: 'hamza', body: { name: 'Mystery', category: 'Nope', unit: 'pc' } });
    assert.equal(cat.status, 400);
    const shopNoPrice = await call('POST', '/api/catalog/ingredients', { as: 'hamza', body: { name: 'Mystery', category: 'Other', unit: 'pc', shop: 'store' } });
    assert.equal(shopNoPrice.status, 400);
    const guest = await call('POST', '/api/catalog/ingredients', { body: { name: 'Mystery', category: 'Other', unit: 'pc' } });
    assert.equal(guest.status, 401);
  });

  test('only moderators edit, approve and delete ingredients', async () => {
    assert.equal((await call('PATCH', '/api/catalog/ingredients/paneer', { as: 'hamza', body: { kcal: 265 } })).status, 403);
    const edit = await call('PATCH', '/api/catalog/ingredients/paneer', { as: 'mod', body: { kcal: 265, protein: 18, carbs: 1, fat: 21 } });
    assert.equal(edit.status, 200);
    assert.deepEqual(edit.data.ingredient.n, { kcal: 265, protein: 18, carbs: 1, fat: 21 });
    assert.equal(edit.data.ingredient.sprite, 'cheese'); // untouched fields stay
    assert.equal((await call('POST', '/api/catalog/ingredients/paneer/approve', { as: 'mod' })).status, 200);
    assert.equal((await ingredient('paneer')).status, 'approved');
    const used = await call('DELETE', '/api/catalog/ingredients/paneer', { as: 'mod' });
    assert.equal(used.status, 409); // a recipe uses it
    assert.match(used.data.error, /Merge/);
  });

  test('merging a duplicate moves recipes, pantries and prices over', async () => {
    await call('POST', '/api/catalog/ingredients', { as: 'sana', body: { name: 'Cottage cheese', category: 'Dairy & eggs', unit: 'g', shop: 'veg', price: 300 } });
    await call('PUT', '/api/me/pantry', { as: 'sana', body: { items: ['cottagecheese'] } });
    const r = await call('POST', '/api/recipes', { as: 'sana', body: recipe({ title: 'Cheesy toast', ingredients: [{ id: 'cottagecheese', qty: 40 }, { id: 'bread', qty: 2 }] }) });
    assert.equal((await call('POST', '/api/catalog/ingredients/cottagecheese/merge', { as: 'sana', body: { into: 'paneer' } })).status, 403);
    assert.equal((await call('POST', '/api/catalog/ingredients/cottagecheese/merge', { as: 'mod', body: { into: 'paneer' } })).status, 200);
    const data = await boot('sana');
    assert.equal(data.catalog.ingredients.some((i) => i.id === 'cottagecheese'), false);
    assert.deepEqual(data.mine.pantry, ['paneer']);
    assert.ok(data.catalog.prices.some((p) => p.ingredient === 'paneer' && p.shop === 'veg'));
    const mine = data.recipes.find((x) => x.id === r.data.recipe.id);
    assert.deepEqual(mine.ingredients.map((i) => i.id), ['paneer', 'bread']);
  });

  test('unused ingredients can be deleted', async () => {
    await call('POST', '/api/catalog/ingredients', { as: 'hamza', body: { name: 'Typo ingredient', category: 'Other', unit: 'pc' } });
    assert.equal((await call('DELETE', '/api/catalog/ingredients/typoingredient', { as: 'mod' })).status, 200);
  });
});

describe('prices, shops and settings', () => {
  test('moderators set prices directly; students cannot', async () => {
    assert.equal((await call('PUT', '/api/catalog/prices', { as: 'demo', body: { ingredient: 'egg', shop: 'veg', price: 40 } })).status, 403);
    assert.equal((await call('PUT', '/api/catalog/prices', { as: 'mod', body: { ingredient: 'egg', shop: 'veg', price: 40, inStock: true } })).status, 200);
    assert.ok((await boot()).catalog.prices.some((p) => p.ingredient === 'egg' && p.shop === 'veg' && p.price === 40));
    assert.equal((await call('DELETE', '/api/catalog/prices/egg/veg', { as: 'mod' })).status, 200);
    assert.ok(!(await boot()).catalog.prices.some((p) => p.ingredient === 'egg' && p.shop === 'veg'));
  });

  test('admins add, edit and remove shops', async () => {
    assert.equal((await call('POST', '/api/catalog/shops', { as: 'mod', body: { name: 'Night Canteen' } })).status, 403);
    const made = await call('POST', '/api/catalog/shops', { as: 'admin', body: { name: 'Night Canteen', where: 'Hostel 9', hours: '9pm – 4am', sprite: 'noodles' } });
    assert.equal(made.status, 201);
    const id = made.data.shop.id;
    const dup = await call('POST', '/api/catalog/shops', { as: 'admin', body: { name: 'night canteen' } });
    assert.equal(dup.status, 409);
    const edit = await call('PATCH', `/api/catalog/shops/${id}`, { as: 'admin', body: { name: 'Night Canteen', where: 'Hostel 9', hours: '10pm – 4am', sprite: 'noodles', active: false } });
    assert.equal(edit.data.shop.hours, '10pm – 4am');
    assert.equal(edit.data.shop.active, false);
    await call('PUT', '/api/catalog/prices', { as: 'admin', body: { ingredient: 'noodles', shop: id, price: 90 } });
    assert.equal((await call('DELETE', `/api/catalog/shops/${id}`, { as: 'admin' })).status, 200);
    const data = await boot();
    assert.ok(!data.catalog.shops.some((s) => s.id === id));
    assert.ok(!data.catalog.prices.some((p) => p.shop === id));
  });

  test('admins change site settings, which apply everywhere', async () => {
    const ann = { active: true, text: 'Tuck shop closed Friday' };
    assert.equal((await call('PUT', '/api/catalog/settings/announcement', { as: 'mod', body: ann })).status, 403);
    assert.equal((await call('PUT', '/api/catalog/settings/announcement', { as: 'admin', body: ann })).status, 200);
    assert.deepEqual((await boot()).catalog.settings.announcement, ann);
    assert.equal((await call('PUT', '/api/catalog/settings/announcement', { as: 'admin', body: { active: true, text: '' } })).status, 400);
    const badTag = await call('PUT', '/api/catalog/settings/challenge', {
      as: 'admin', body: { active: true, title: 'Rice week', desc: '', tag: 'no-such-tag', ends: '2026-12-31', sprite: 'rice' },
    });
    assert.equal(badTag.status, 400);
    assert.equal((await call('PUT', '/api/catalog/settings/nonsense', { as: 'admin', body: {} })).status, 404);

    await call('PUT', '/api/catalog/settings/hostels', { as: 'admin', body: ['Hostel 1', 'Hostel 2', 'Hostel 13'] });
    const signup = await call('POST', '/api/auth/signup', { body: { name: 'New Kid', email: 'u2025100@giki.edu.pk', password: 'longenough1', hostel: 'Hostel 13' } });
    assert.equal(signup.status, 201);
    const old = await call('POST', '/api/auth/signup', { body: { name: 'Old Kid', email: 'u2025101@giki.edu.pk', password: 'longenough1', hostel: 'Hostel 7' } });
    assert.equal(old.status, 400);
    assert.equal((await call('DELETE', '/api/catalog/settings/hostels', { as: 'admin' })).status, 200);
    assert.ok((await boot()).catalog.settings.hostels.includes('Hostel 7'));
  });
});

describe('editing and removing your own posts', () => {
  let id;
  test('editing a published recipe sends it back for review; others cannot edit', async () => {
    const r = await call('POST', '/api/recipes', { as: 'hamza', body: recipe({ title: 'Hamza Toast' }) });
    id = r.data.recipe.id;
    await call('PATCH', `/api/recipes/${id}/moderation`, { as: 'mod', body: { status: 'approved' } });
    assert.equal((await call('PUT', `/api/recipes/${id}`, { as: 'demo', body: recipe({ title: 'Hacked' }) })).status, 403);
    const edited = await call('PUT', `/api/recipes/${id}`, { as: 'hamza', body: recipe({ title: 'Hamza Toast v2' }) });
    assert.equal(edited.status, 200);
    assert.equal(edited.data.recipe.title, 'Hamza Toast v2');
    assert.equal(edited.data.recipe.status, 'pending');
    const modEdit = await call('PUT', `/api/recipes/${id}`, { as: 'mod', body: recipe({ title: 'Hamza Toast v3' }) });
    assert.equal(modEdit.data.recipe.status, 'pending'); // a moderator's fix doesn't change the status
    await call('PATCH', `/api/recipes/${id}/moderation`, { as: 'mod', body: { status: 'approved' } });
  });

  test('moderators can take a published recipe down with a reason', async () => {
    const down = await call('PATCH', `/api/recipes/${id}/moderation`, { as: 'mod', body: { status: 'rejected', reason: 'Needs a photo' } });
    assert.equal(down.status, 200);
    assert.ok(!(await boot()).recipes.some((r) => r.id === id));
    await call('PATCH', `/api/recipes/${id}/moderation`, { as: 'mod', body: { status: 'approved' } });
  });

  test('one review per person (posting again updates it), and no reviewing your own recipe', async () => {
    const first = await call('POST', `/api/recipes/${id}/reviews`, { as: 'demo', body: { stars: 3, text: 'OK', madeIt: true } });
    assert.equal(first.status, 201);
    const second = await call('POST', `/api/recipes/${id}/reviews`, { as: 'demo', body: { stars: 5, text: 'Better second time', madeIt: false } });
    assert.equal(second.status, 200);
    assert.equal(second.data.updated, true);
    assert.ok(!(await boot('demo')).mine.madeIt.includes(id));
    const mine = (await boot()).reviews.filter((r) => r.recipe === id && r.user === 'demo');
    assert.equal(mine.length, 1);
    assert.equal(mine[0].stars, 5);
    assert.equal((await call('POST', `/api/recipes/${id}/reviews`, { as: 'hamza', body: { stars: 5 } })).status, 400);
  });

  test('people remove their own reviews, questions and answers; moderators can remove anything', async () => {
    const review = (await boot()).reviews.find((r) => r.recipe === id && r.user === 'demo');
    assert.equal((await call('DELETE', `/api/recipes/reviews/${review.id}`, { as: 'sana' })).status, 403);
    assert.equal((await call('DELETE', `/api/recipes/reviews/${review.id}`, { as: 'demo' })).status, 200);
    const q = await call('POST', `/api/recipes/${id}/questions`, { as: 'sana', body: { text: 'Gas stove ok?' } });
    const a = await call('POST', `/api/recipes/questions/${q.data.question.id}/answers`, { as: 'hamza', body: { text: 'Yes' } });
    assert.equal((await call('DELETE', `/api/recipes/answers/${a.data.answer.id}`, { as: 'sana' })).status, 403);
    assert.equal((await call('DELETE', `/api/recipes/answers/${a.data.answer.id}`, { as: 'mod' })).status, 200);
    assert.equal((await call('DELETE', `/api/recipes/questions/${q.data.question.id}`, { as: 'sana' })).status, 200);
    assert.ok(!(await boot()).questions.some((x) => x.id === q.data.question.id));
  });
});

describe('account settings', () => {
  test('change password needs the current one', async () => {
    const signup = await call('POST', '/api/auth/signup', { body: { name: 'Temp User', email: 'u2025102@giki.edu.pk', password: 'firstpass1', hostel: 'Hostel 3' } });
    tokens.temp = signup.data.token;
    assert.equal((await call('PATCH', '/api/auth/password', { as: 'temp', body: { current: 'wrong', next: 'secondpass2' } })).status, 400);
    assert.equal((await call('PATCH', '/api/auth/password', { as: 'temp', body: { current: 'firstpass1', next: 'secondpass2' } })).status, 200);
    assert.equal((await login('u2025102@giki.edu.pk', 'firstpass1')).status, 401);
    assert.equal((await login('u2025102@giki.edu.pk', 'secondpass2')).status, 200);
  });

  test('deleting your account needs your password and removes you', async () => {
    assert.equal((await call('DELETE', '/api/auth/me', { as: 'temp', body: { password: 'nope' } })).status, 400);
    assert.equal((await call('DELETE', '/api/auth/me', { as: 'temp', body: { password: 'secondpass2' } })).status, 200);
    assert.equal((await login('u2025102@giki.edu.pk', 'secondpass2')).status, 401);
    assert.equal((await call('GET', '/api/bootstrap', { as: 'temp' })).status, 401);
  });

  test('the only admin cannot delete their own account', async () => {
    const res = await call('DELETE', '/api/auth/me', { as: 'admin', body: { password: config.seedPassword } });
    assert.equal(res.status, 400);
    assert.match(res.data.error, /only admin/);
  });
});

describe('admin tools', () => {
  test('analytics are for moderators and admins', async () => {
    assert.equal((await call('GET', '/api/admin/stats', { as: 'demo' })).status, 403);
    const { status, data } = await call('GET', '/api/admin/stats', { as: 'mod' });
    assert.equal(status, 200);
    assert.ok(data.totals.users >= 9);
    assert.ok(data.totals.published >= 14);
    assert.equal(data.stalePrices.length, Math.min(50, data.totals.stalePrices));
    assert.equal(data.visits.length, 30);
    assert.ok(data.visits.at(-1).n >= 1); // today's page loads were counted
    assert.ok(data.active.at(-1).n >= 1);
    assert.ok(data.topRecipes.length > 0);
    assert.ok(data.topIngredients.length > 0);
    const all = await call('GET', '/api/admin/recipes', { as: 'mod' });
    assert.ok(all.data.recipes.length >= 16);
  });

  test('people management is for admins only', async () => {
    assert.equal((await call('GET', '/api/admin/users', { as: 'mod' })).status, 403);
    const { data } = await call('GET', '/api/admin/users', { as: 'admin' });
    const sana = data.users.find((u) => u.id === 'sana');
    assert.equal(sana.email, 'sana@giki.edu.pk');
    assert.equal((await call('PATCH', '/api/admin/users/admin', { as: 'admin', body: { role: 'student' } })).status, 400);
  });

  test('roles, suspension and password resets', async () => {
    assert.equal((await call('PATCH', '/api/admin/users/sana', { as: 'admin', body: { role: 'moderator' } })).status, 200);
    tokens.sana = (await login('sana@giki.edu.pk')).data.token;
    assert.equal((await call('GET', '/api/admin/stats', { as: 'sana' })).status, 200);

    assert.equal((await call('PATCH', '/api/admin/users/hamza', { as: 'admin', body: { suspended: true } })).status, 200);
    assert.equal((await login('hamza@giki.edu.pk')).status, 403);
    assert.equal((await call('GET', '/api/bootstrap', { as: 'hamza' })).status, 401);
    await call('PATCH', '/api/admin/users/hamza', { as: 'admin', body: { suspended: false } });
    assert.equal((await login('hamza@giki.edu.pk')).status, 200);

    const reset = await call('POST', '/api/admin/users/hamza/password', { as: 'admin' });
    assert.equal(reset.status, 200);
    assert.equal((await login('hamza@giki.edu.pk')).status, 401);
    assert.equal((await login('hamza@giki.edu.pk', reset.data.password)).status, 200);
  });

  test('admins can remove an account, but not their own', async () => {
    assert.equal((await call('DELETE', '/api/admin/users/admin', { as: 'admin' })).status, 400);
    assert.equal((await call('DELETE', '/api/admin/users/zara', { as: 'admin' })).status, 200);
    assert.equal((await login('zara@giki.edu.pk')).status, 401);
    assert.ok(!(await boot()).users.zara);
  });
});

describe('public profiles', () => {
  test('anyone can open a profile by handle, with the numbers behind badges', async () => {
    const res = await call('GET', '/api/users/HAMZA_COOKS');
    assert.equal(res.status, 200);
    assert.equal(res.data.user.id, 'hamza');
    assert.equal(res.data.user.email, undefined, 'emails stay private');
    assert.equal(res.data.user.password_hash, undefined);
    for (const k of ['cooked', 'published', 'reviews', 'answers', 'priceUpdates', 'ingredients', 'cooksReceived', 'challenge']) {
      assert.equal(typeof res.data.stats[k], 'number', k);
    }
    assert.ok(res.data.stats.published >= 1);
  });

  test('cooking, answering and adding ingredients show up in the numbers', async () => {
    const handle = (await boot()).users.demo.handle;
    const before = (await call('GET', `/api/users/${handle}`)).data.stats;
    const q = (await call('POST', '/api/recipes/kettle-egg-noodles/questions', { as: 'hamza', body: { text: 'More lemon?' } })).data.question;
    await call('POST', `/api/recipes/questions/${q.id}/answers`, { as: 'demo', body: { text: 'Yes, a little.' } });
    await call('POST', '/api/recipes/kettle-egg-noodles/reviews', { as: 'demo', body: { stars: 5, text: '', madeIt: true } });
    const after = (await call('GET', `/api/users/${handle}`)).data.stats;
    assert.equal(after.answers, before.answers + 1);
    assert.ok(after.cooked >= 1);
  });

  test('unknown or suspended people are not found', async () => {
    assert.equal((await call('GET', '/api/users/nobody_here')).status, 404);
    await call('PATCH', '/api/admin/users/sana', { as: 'admin', body: { suspended: true } });
    const handle = (await call('GET', '/api/admin/users', { as: 'admin' })).data.users.find((u) => u.id === 'sana').handle;
    assert.equal((await call('GET', `/api/users/${handle}`)).status, 404);
    await call('PATCH', '/api/admin/users/sana', { as: 'admin', body: { suspended: false } });
  });
});

describe('topping up an existing database', () => {
  test('migration 003 adds missing ingredients and fixes untouched sample recipes, keeping student data', async () => {
    const { getPool } = await import('../src/db.js');
    const { migrate } = await import('../db/migrations.js');
    const c = await getPool().connect();
    try {
      // Pretend the database is from before 003: no tuna, an old recipe title, and a student-added "Kimchi".
      await c.query("DELETE FROM recipe_ingredients WHERE ingredient_id = 'tuna'");
      await c.query("DELETE FROM ingredients WHERE id = 'tuna'");
      await c.query("UPDATE recipes SET title = 'Old title' WHERE id = 'chicken-mayo-sandwich'");
      // Another sample recipe its author has since edited (whichever is still there after earlier tests).
      const { rows: [{ id: edited }] } = await c.query("SELECT id FROM recipes WHERE id IN ('fruit-chaat','pb-banana-toast','kettle-boiled-eggs','aloo-rice-cooker') LIMIT 1");
      await c.query("UPDATE recipes SET title = 'Edited by author', edited_at = now() WHERE id = $1", [edited]);
      await c.query("INSERT INTO ingredients (id, name, status) VALUES ('kimchi-x', 'Kimchi', 'new') ON CONFLICT DO NOTHING");
      await c.query("DELETE FROM schema_migrations WHERE id = '003-more-ingredients'");
      assert.deepEqual(await migrate(c), ['003-more-ingredients']);

      const { rows: [tuna] } = await c.query("SELECT name FROM ingredients WHERE id = 'tuna'");
      assert.equal(tuna.name, 'Tuna (tin)');
      assert.ok((await c.query("SELECT 1 FROM prices WHERE ingredient_id = 'tuna'")).rowCount >= 1, 'comes with a shop price');
      const titles = Object.fromEntries((await c.query("SELECT id, title FROM recipes WHERE id IN ('chicken-mayo-sandwich', $1)", [edited])).rows.map((r) => [r.id, r.title]));
      assert.equal(titles['chicken-mayo-sandwich'], 'Spicy Chicken Mayo Toastie');
      assert.equal(titles[edited], 'Edited by author', "an author's edit is kept");
      assert.equal((await c.query("SELECT 1 FROM ingredients WHERE id = 'kimchi-x'")).rowCount, 1);
      assert.deepEqual(await migrate(c), [], 'running again changes nothing');
    } finally {
      c.release();
    }
  });
});

describe('feedback for the team', () => {
  test('guests and students can send a bug or idea; it needs a kind and some text', async () => {
    assert.equal((await call('POST', '/api/feedback', { body: { kind: 'bug', text: 'The shops table scrolls oddly on my phone.', page: '/guide' } })).status, 201);
    assert.equal((await call('POST', '/api/feedback', { as: 'demo', body: { kind: 'idea', text: 'Add a dark mode please', contact: 'demo on WhatsApp' } })).status, 201);
    const bad = await call('POST', '/api/feedback', { body: { kind: 'rant', text: 'hi' } });
    assert.equal(bad.status, 400);
    assert.ok(bad.data.fields.kind && bad.data.fields.text);
  });

  test('only moderators and admins can read and close notes', async () => {
    assert.equal((await call('GET', '/api/feedback')).status, 401);
    assert.equal((await call('GET', '/api/feedback', { as: 'demo' })).status, 403);
    const list = (await call('GET', '/api/feedback', { as: 'mod' })).data.feedback;
    const idea = list.find((f) => f.kind === 'idea');
    assert.equal(idea.user, 'demo');
    assert.equal(list.find((f) => f.kind === 'bug').user, null, 'guest notes have no author');
    const boot = await call('GET', '/api/bootstrap', { as: 'mod' });
    assert.ok(boot.data.openFeedback >= 2);

    const done = await call('PATCH', `/api/feedback/${idea.id}`, { as: 'mod', body: { status: 'done', note: 'On the list' } });
    assert.equal(done.data.feedback.status, 'done');
    assert.equal(done.data.feedback.note, 'On the list');
    assert.equal((await call('PATCH', `/api/feedback/${idea.id}`, { as: 'demo', body: { status: 'open' } })).status, 403);
    assert.equal((await call('DELETE', `/api/feedback/${idea.id}`, { as: 'admin' })).status, 200);
    assert.equal((await call('DELETE', `/api/feedback/${idea.id}`, { as: 'admin' })).status, 404);
  });
});

describe('appliance recipes on an existing database', () => {
  test('migration 005 adds missing sample recipes once', async () => {
    const { getPool } = await import('../src/db.js');
    const { migrate } = await import('../db/migrations.js');
    const c = await getPool().connect();
    try {
      await c.query("DELETE FROM recipes WHERE id = 'banana-lassi'");
      await c.query("DELETE FROM schema_migrations WHERE id = '005-appliance-recipes'");
      assert.deepEqual(await migrate(c), ['005-appliance-recipes']);
      const { rows: [r] } = await c.query("SELECT status, appliances FROM recipes WHERE id = 'banana-lassi'");
      assert.equal(r.status, 'approved');
      assert.deepEqual(r.appliances, ['blender']);
      assert.equal((await c.query("SELECT 1 FROM recipe_steps WHERE recipe_id = 'banana-lassi'")).rowCount, 3);
      assert.deepEqual(await migrate(c), []);
    } finally {
      c.release();
    }
  });
});

describe('photo addresses', () => {
  test('photos are served from our own site and stored addresses round-trip', async () => {
    const { photoUrl, storeImage } = await import('../src/images.js');
    assert.equal(photoUrl('/uploads/abc-1.jpg'), '/uploads/abc-1.jpg');
    assert.equal(photoUrl('/api/photos/abc-1.jpg'), '/uploads/abc-1.jpg');
    assert.equal(photoUrl('oats'), 'oats');
    assert.equal(await storeImage('/api/photos/abc-1.jpg'), '/uploads/abc-1.jpg');
    assert.equal((await fetch(`${base}/api/photos/..%2Fsecret.jpg`, { redirect: 'manual' })).status, 404);
    assert.equal((await fetch(`${base}/api/photos/not-a-photo.txt`, { redirect: 'manual' })).status, 404);
    const ok = await fetch(`${base}/api/photos/abc-1.jpg`, { redirect: 'manual' });
    assert.equal(ok.status, 301);
    assert.equal(ok.headers.get('location'), '/uploads/abc-1.jpg');
  });
});
