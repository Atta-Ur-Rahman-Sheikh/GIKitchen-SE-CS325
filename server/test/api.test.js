// End-to-end API tests against the gikitchen_test database (reset before the run).
// Run: npm test   (needs the Docker database: npm run db)
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';

process.env.NODE_ENV = 'test';
const { createApp } = await import('../src/app.js');
const { closeDb } = await import('../src/db.js');
const { seed } = await import('../db/seed.js');
const { config } = await import('../src/config.js');
const { INGREDIENTS } = await import('../src/shared.js');
const { RECIPES } = await import('../../client/src/data/recipes.js');
const UPLOAD_DIR = await (await import('../src/images.js')).uploadDir();

// 1x1 transparent PNG
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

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

const validRecipe = (over = {}) => ({
  title: 'Test Kettle Oats',
  desc: 'Oats in a mug.',
  meal: 'Breakfast',
  prep: 2,
  cook: 5,
  servings: 1,
  appliances: ['kettle'],
  tags: ['quick'],
  ingredients: [{ id: 'oats', qty: 40 }, { id: 'milk', qty: 150 }],
  steps: [{ text: 'Pour hot milk over the oats.', photo: PNG }],
  cover: PNG,
  ...over,
});

before(async () => {
  await seed({ quiet: true });
  server = createApp({ serveFiles: { uploads: UPLOAD_DIR } }).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
  for (const who of ['demo', 'mod', 'hamza', 'admin']) {
    const { data } = await call('POST', '/api/auth/login', { body: { email: `${who}@giki.edu.pk`, password: config.seedPassword } });
    tokens[who] = data.token;
  }
});

after(async () => {
  server?.close();
  await closeDb();
});

describe('health and errors', () => {
  test('health check reports the database is up', async () => {
    const { status, data } = await call('GET', '/api/health');
    assert.equal(status, 200);
    assert.equal(data.ok, true);
  });

  test('unknown endpoints return a JSON 404', async () => {
    const { status, data } = await call('GET', '/api/nope');
    assert.equal(status, 404);
    assert.match(data.error, /No such API endpoint/);
  });

  test('a bad token is rejected', async () => {
    const { status, data } = await call('GET', '/api/bootstrap', { as: 'not-a-real-token' });
    assert.equal(status, 401);
    assert.match(data.error, /session/i);
  });
});

describe('accounts', () => {
  test('sign-up needs a GIKI email', async () => {
    const { status, data } = await call('POST', '/api/auth/signup', { body: { name: 'Ali', email: 'ali@gmail.com', password: 'longenough1', hostel: 'Hostel 2' } });
    assert.equal(status, 400);
    assert.match(data.fields.email, /giki\.edu\.pk/);
  });

  test('sign-up needs an 8+ character password', async () => {
    const { status, data } = await call('POST', '/api/auth/signup', { body: { name: 'Ali', email: 'ali@giki.edu.pk', password: 'short', hostel: 'Hostel 2' } });
    assert.equal(status, 400);
    assert.ok(data.fields.password);
  });

  test('sign-up creates an account, keeps the guest pantry, and blocks duplicates', async () => {
    const body = { name: 'Ali Khan', email: 'U2025001@GIKI.edu.pk', password: 'longenough1', hostel: 'Hostel 2', pantry: ['egg', 'bogus'], appliances: ['kettle'] };
    const first = await call('POST', '/api/auth/signup', { body });
    assert.equal(first.status, 201);
    assert.equal(first.data.user.email, 'u2025001@giki.edu.pk');
    assert.equal(first.data.user.handle, 'u2025001');
    assert.equal(first.data.user.role, 'student');
    assert.ok(!('password_hash' in first.data.user));
    tokens.ali = first.data.token;

    const boot = await call('GET', '/api/bootstrap', { as: 'ali' });
    assert.deepEqual(boot.data.mine.pantry, ['egg']);
    assert.deepEqual(boot.data.mine.appliances, ['kettle']);

    const dup = await call('POST', '/api/auth/signup', { body });
    assert.equal(dup.status, 409);
  });

  test('login rejects a wrong password and accepts the right one', async () => {
    const bad = await call('POST', '/api/auth/login', { body: { email: 'demo@giki.edu.pk', password: 'nope' } });
    assert.equal(bad.status, 401);
    const good = await call('POST', '/api/auth/login', { body: { email: 'DEMO@giki.edu.pk', password: config.seedPassword } });
    assert.equal(good.status, 200);
    assert.ok(good.data.token);
  });

  test('profile can be edited, with validation', async () => {
    const ok = await call('PATCH', '/api/auth/me', { as: 'ali', body: { bio: 'Kettle chef', sprite: 'egg' } });
    assert.equal(ok.status, 200);
    assert.equal(ok.data.user.bio, 'Kettle chef');
    const bad = await call('PATCH', '/api/auth/me', { as: 'ali', body: { sprite: 'not-a-sprite' } });
    assert.equal(bad.status, 400);
  });
});

describe('browsing and personal kitchen', () => {
  test('guests see published recipes, prices and no private data', async () => {
    const { status, data } = await call('GET', '/api/bootstrap');
    assert.equal(status, 200);
    assert.equal(data.me, null);
    assert.equal(data.recipes.length, RECIPES.length);
    assert.ok(data.recipes.every((r) => r.status === 'approved'));
    assert.ok(data.catalog.prices.length > 0);
    assert.equal(data.catalog.ingredients.length, INGREDIENTS.length);
    assert.ok(data.catalog.shops.length >= 4);
    assert.ok(data.catalog.settings.hostels.includes('Hostel 2'));
    assert.equal(data.mine, undefined);
    assert.equal(data.reports, undefined);
    assert.ok(Object.values(data.users).every((u) => !('email' in u)));
  });

  test('pantry and appliances save; removed ingredients are dropped quietly', async () => {
    const stale = await call('PUT', '/api/me/pantry', { as: 'demo', body: { items: ['egg', 'unicorn'] } });
    assert.deepEqual(stale.data.items, ['egg']);
    const bad = await call('PUT', '/api/me/appliances', { as: 'demo', body: { items: ['teleporter'] } });
    assert.equal(bad.status, 400);
    const ok = await call('PUT', '/api/me/pantry', { as: 'demo', body: { items: ['egg', 'bread', 'egg'] } });
    assert.deepEqual(ok.data.items, ['egg', 'bread']);
    await call('PUT', '/api/me/appliances', { as: 'demo', body: { items: ['kettle', 'ricecooker'] } });
    const { data } = await call('GET', '/api/bootstrap', { as: 'demo' });
    assert.deepEqual(data.mine.pantry.sort(), ['bread', 'egg']);
    assert.deepEqual(data.mine.appliances.sort(), ['kettle', 'ricecooker']);
  });

  test('favourites and notes', async () => {
    assert.equal((await call('PUT', '/api/me/favourites/mug-cake', { as: 'demo' })).status, 200);
    assert.equal((await call('PUT', '/api/me/favourites/does-not-exist', { as: 'demo' })).status, 404);
    await call('PUT', '/api/me/notes/mug-cake', { as: 'demo', body: { text: 'Use less sugar' } });
    let { data } = await call('GET', '/api/bootstrap', { as: 'demo' });
    assert.ok(data.mine.favourites.includes('mug-cake'));
    assert.equal(data.mine.notes['mug-cake'], 'Use less sugar');
    await call('DELETE', '/api/me/favourites/mug-cake', { as: 'demo' });
    await call('PUT', '/api/me/notes/mug-cake', { as: 'demo', body: { text: '' } });
    ({ data } = await call('GET', '/api/bootstrap', { as: 'demo' }));
    assert.ok(!data.mine.favourites.includes('mug-cake'));
    assert.equal(data.mine.notes['mug-cake'], undefined);
  });

  test('personal routes need a login', async () => {
    const { status } = await call('PUT', '/api/me/pantry', { body: { items: [] } });
    assert.equal(status, 401);
  });
});

describe('recipes and moderation', () => {
  let recipeId;
  let coverPath;

  test('invalid recipes are rejected with field errors', async () => {
    const { status, data } = await call('POST', '/api/recipes', {
      as: 'demo', body: validRecipe({ title: 'Hi', servings: 0, ingredients: [], steps: [] }),
    });
    assert.equal(status, 400);
    assert.ok(data.fields.title);
    assert.ok(data.fields.servings);
    assert.ok(data.fields.ingredients);
    assert.ok(data.fields.steps);
  });

  test('non-image photos are rejected', async () => {
    const { status, data } = await call('POST', '/api/recipes', { as: 'demo', body: validRecipe({ cover: 'data:text/plain;base64,aGVsbG8=' }) });
    assert.equal(status, 400);
    assert.match(data.error, /JPG, PNG/);
  });

  test('guests cannot submit recipes', async () => {
    assert.equal((await call('POST', '/api/recipes', { body: validRecipe() })).status, 401);
  });

  test('a new recipe is saved as pending with its photos stored as files', async () => {
    const { status, data } = await call('POST', '/api/recipes', { as: 'demo', body: validRecipe() });
    assert.equal(status, 201);
    recipeId = data.recipe.id;
    coverPath = data.recipe.cover;
    assert.equal(data.recipe.status, 'pending');
    assert.equal(data.recipe.author, 'demo');
    assert.match(coverPath, /^\/uploads\/.+\.png$/);
    assert.match(data.recipe.steps[0].photo, /^\/uploads\//);
    assert.ok(existsSync(path.join(UPLOAD_DIR, path.basename(coverPath))));
    const img = await fetch(base + coverPath);
    assert.equal(img.status, 200);
  });

  test('pending recipes are visible to the author and moderators only', async () => {
    const seen = async (as) => (await call('GET', '/api/bootstrap', { as })).data.recipes.some((r) => r.id === recipeId);
    assert.equal(await seen(undefined), false);
    assert.equal(await seen('hamza'), false);
    assert.equal(await seen('demo'), true);
    assert.equal(await seen('mod'), true);
  });

  test('only moderators can moderate, and rejections need a reason', async () => {
    assert.equal((await call('PATCH', `/api/recipes/${recipeId}/moderation`, { as: 'demo', body: { status: 'approved' } })).status, 403);
    const noReason = await call('PATCH', `/api/recipes/${recipeId}/moderation`, { as: 'mod', body: { status: 'rejected' } });
    assert.equal(noReason.status, 400);
    assert.ok(noReason.data.fields.reason);
  });

  test('reviews are only allowed once published', async () => {
    const { status } = await call('POST', `/api/recipes/${recipeId}/reviews`, { as: 'hamza', body: { stars: 5 } });
    assert.equal(status, 404); // not visible to hamza yet
  });

  test('approving publishes the recipe for everyone', async () => {
    const { status } = await call('PATCH', `/api/recipes/${recipeId}/moderation`, { as: 'mod', body: { status: 'approved' } });
    assert.equal(status, 200);
    const again = await call('PATCH', `/api/recipes/${recipeId}/moderation`, { as: 'mod', body: { status: 'approved' } });
    assert.equal(again.status, 400);
    const { data } = await call('GET', '/api/bootstrap');
    assert.ok(data.recipes.some((r) => r.id === recipeId));
  });

  test('reviews, "made it" records, questions and answers', async () => {
    const bad = await call('POST', `/api/recipes/${recipeId}/reviews`, { as: 'hamza', body: { stars: 9 } });
    assert.equal(bad.status, 400);
    const rv = await call('POST', `/api/recipes/${recipeId}/reviews`, { as: 'hamza', body: { stars: 4, text: 'Nice', madeIt: true, photo: PNG } });
    assert.equal(rv.status, 201);
    assert.match(rv.data.review.photo, /^\/uploads\//);
    const q = await call('POST', `/api/recipes/${recipeId}/questions`, { as: 'hamza', body: { text: 'Can I use water?' } });
    assert.equal(q.status, 201);
    const a = await call('POST', `/api/recipes/questions/${q.data.question.id}/answers`, { as: 'demo', body: { text: 'Yes!' } });
    assert.equal(a.status, 201);
    const { data } = await call('GET', '/api/bootstrap', { as: 'hamza' });
    assert.ok(data.mine.madeIt.includes(recipeId));
    const question = data.questions.find((x) => x.id === q.data.question.id);
    assert.equal(question.answers[0].text, 'Yes!');
  });

  test('a rejected recipe shows its reason to the author', async () => {
    const created = await call('POST', '/api/recipes', { as: 'demo', body: validRecipe({ title: 'Second test', cover: null, steps: [{ text: 'Mix.' }] }) });
    const id = created.data.recipe.id;
    await call('PATCH', `/api/recipes/${id}/moderation`, { as: 'mod', body: { status: 'rejected', reason: 'Add amounts please' } });
    const { data } = await call('GET', '/api/bootstrap', { as: 'demo' });
    const r = data.recipes.find((x) => x.id === id);
    assert.equal(r.status, 'rejected');
    assert.equal(r.reason, 'Add amounts please');
  });

  test('only the author (or a moderator) can delete, and files are cleaned up', async () => {
    assert.equal((await call('DELETE', `/api/recipes/${recipeId}`, { as: 'hamza' })).status, 403);
    assert.equal((await call('DELETE', `/api/recipes/${recipeId}`)).status, 401);
    const ok = await call('DELETE', `/api/recipes/${recipeId}`, { as: 'demo' });
    assert.equal(ok.status, 200);
    assert.equal(existsSync(path.join(UPLOAD_DIR, path.basename(coverPath))), false);
    const { data } = await call('GET', '/api/bootstrap', { as: 'hamza' });
    assert.ok(!data.recipes.some((r) => r.id === recipeId));
    assert.ok(!data.reviews.some((r) => r.recipe === recipeId));
    assert.ok(!data.mine.madeIt.includes(recipeId));
    assert.equal((await call('DELETE', `/api/recipes/${recipeId}`, { as: 'demo' })).status, 404);
  });
});

describe('reports', () => {
  test('price updates can be applied by a moderator', async () => {
    const sent = await call('POST', '/api/reports', { as: 'demo', body: { kind: 'availability', target: 'egg', shop: 'store', price: 450, inStock: false } });
    assert.equal(sent.status, 201);
    const { data } = await call('GET', '/api/bootstrap', { as: 'mod' });
    const report = data.reports.find((r) => r.kind === 'availability' && r.status === 'open');
    assert.ok(report);
    assert.equal((await call('PATCH', `/api/reports/${report.id}`, { as: 'demo', body: { action: 'apply' } })).status, 403);
    assert.equal((await call('PATCH', `/api/reports/${report.id}`, { as: 'mod', body: { action: 'apply' } })).status, 200);
    const after = await call('GET', '/api/bootstrap');
    const price = after.data.catalog.prices.find((p) => p.ingredient === 'egg' && p.shop === 'store');
    assert.equal(price.price, 450);
    assert.equal(price.inStock, false);
    assert.equal((await call('PATCH', `/api/reports/${report.id}`, { as: 'mod', body: { action: 'dismiss' } })).status, 400);
  });

  test('error reports need text and a real recipe, and can be dismissed', async () => {
    assert.equal((await call('POST', '/api/reports', { as: 'demo', body: { kind: 'error', target: 'mug-cake', text: '' } })).status, 400);
    assert.equal((await call('POST', '/api/reports', { as: 'demo', body: { kind: 'error', target: 'ghost', text: 'Wrong amount' } })).status, 404);
    assert.equal((await call('POST', '/api/reports', { as: 'demo', body: { kind: 'error', target: 'mug-cake', text: 'Sugar amount looks off' } })).status, 201);
    const { data } = await call('GET', '/api/bootstrap', { as: 'mod' });
    const report = data.reports.find((r) => r.kind === 'error' && r.status === 'open');
    assert.equal(report.recipeTitle, '2-Minute Chocolate Mug Cake');
    assert.equal((await call('PATCH', `/api/reports/${report.id}`, { as: 'mod', body: { action: 'apply' } })).status, 400);
    assert.equal((await call('PATCH', `/api/reports/${report.id}`, { as: 'mod', body: { action: 'dismiss' } })).status, 200);
    const mine = await call('GET', '/api/bootstrap', { as: 'demo' });
    assert.equal(mine.data.mine.reportCount, 2);
  });
});
