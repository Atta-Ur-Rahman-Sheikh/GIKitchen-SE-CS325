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
const { deliverPush } = await import('../src/push.js');
const { query } = await import('../src/db.js');
const { INGREDIENTS } = await import('../src/shared.js');
const { RECIPES } = await import('../../client/src/data/recipes.js');
const UPLOAD_DIR = await (await import('../src/images.js')).uploadDir();

// 1x1 transparent PNG
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

let server;
let base;
const tokens = {};

test('device alerts use authenticated subscriptions, encrypted delivery, deduplication and cleanup', async () => {
  const path = '/api/me/push';
  const as = 'demo';
  assert.equal((await call('GET', path)).status, 401);
  const { data } = await call('GET', path, { as });
  assert.deepEqual(Object.keys(data), ['publicKey']);
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const keys = {
    p256dh: Buffer.from(await crypto.subtle.exportKey('raw', pair.publicKey)).toString('base64url'),
    auth: Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64url'),
  };
  const endpoint = 'https://fcm.googleapis.com/fcm/send/test';
  const body = { endpoint, keys };
  assert.equal((await call('PUT', path, { as, body: { keys, endpoint: 'https://example.org/test' } })).status, 400);
  assert.equal((await call('PUT', path, { as, body })).status, 200);
  const add = () => query("INSERT INTO community_updates(recipient,title,text) VALUES('demo','test','private')");
  const sent = [];
  const fake = async (url, req) => {
    sent.push({ url, req });
    return new Response(null, { status: 201 });
  };
  await deliverPush(fake);
  assert.equal(sent.length, 0);
  await add();
  await call('DELETE', path, { as: 'hamza', body });
  await Promise.all([deliverPush(fake), deliverPush(fake)]);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].url, endpoint);
  assert.equal(sent[0].req.redirect, 'error');
  assert.equal(new Headers(sent[0].req.headers).get('content-encoding'), 'aes128gcm');
  assert.ok(!Buffer.from(sent[0].req.body).includes('private'));
  await deliverPush(fake);
  assert.equal(sent.length, 1);
  await add();
  await call('PUT', '/api/me/notifications/read-all', { as, body: {} });
  await deliverPush(fake);
  assert.equal(sent.length, 1);
  await add();
  await deliverPush(async () => new Response(null, { status: 503 }));
  await deliverPush(fake);
  assert.equal(sent.length, 1);
  await query('UPDATE push_devices SET retry_at=now()');
  await deliverPush(fake);
  assert.equal(sent.length, 2);
  await add();
  await deliverPush(async () => new Response(null, { status: 410 }));
  assert.equal((await query('SELECT * FROM push_devices')).rowCount, 0);
  await call('PUT', path, { as, body });
  await call('DELETE', path, { as, body });
  assert.equal((await query('SELECT * FROM push_devices')).rowCount, 0);
  await query("DELETE FROM community_updates WHERE title='test'");
});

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
    for (const email of ['ali@gmail.com', 'ali@giki.edu.pk', 'u202123@giki.edu.pk', 'u20212345@giki.edu.pk', 'u20212x4@giki.edu.pk']) {
      const { status, data } = await call('POST', '/api/auth/signup', { body: { name: 'Ali', email, password: 'longenough1', hostel: 'Hostel 2' } });
      assert.equal(status, 400);
      assert.match(data.fields.email, /giki\.edu\.pk/);
    }
  });

  test('sign-up needs an 8+ character password', async () => {
    const { status, data } = await call('POST', '/api/auth/signup', { body: { name: 'Ali', email: 'u2025001@giki.edu.pk', password: 'short', hostel: 'Hostel 2' } });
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

  test('no appliance cannot be combined with a kettle', async () => {
    const body = validRecipe({ appliances: ['none', 'kettle'] });
    const result = await call('POST', '/api/recipes', { as: 'demo', body });
    assert.equal(result.status, 400);
    assert.ok(result.data.fields.appliances);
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

  test('a separate recipe cannot reuse and delete an existing upload', async () => {
    const response = await call('POST', '/api/recipes', { as: 'hamza', body: validRecipe({ cover: coverPath }) });
    assert.equal(response.status, 400);
    assert.equal((await fetch(base + coverPath)).status, 200);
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
    const inbox = () => call('GET', '/api/me/notifications', { as: 'demo' });
    const activity = (await inbox()).data.filter((item) => item.recipe === recipeId);
    assert.deepEqual(activity.map((item) => item.kind).sort(), ['questions', 'reviews', 'updates']);
    assert.equal(activity.find((item) => item.kind === 'updates').text, 'Recipe approved');
    assert.ok(activity.every((item) => !item.read));
    const readPath = '/api/me/notifications/questions/' + q.data.question.id;
    assert.equal((await call('PUT', readPath, { as: 'hamza' })).status, 404);
    assert.equal((await call('PUT', readPath, { as: 'demo' })).status, 200);
    assert.ok((await inbox()).data.find((item) => item.kind === 'questions' && item.id === q.data.question.id).read);
    const a = await call('POST', `/api/recipes/questions/${q.data.question.id}/answers`, { as: 'demo', body: { text: 'Yes!' } });
    assert.equal(a.status, 201);
    const replies = await call('GET', '/api/me/notifications', { as: 'hamza' });
    assert.ok(replies.data.some((item) => item.kind === 'answers' && item.id === a.data.answer.id));
    const { data } = await call('GET', '/api/bootstrap', { as: 'hamza' });
    assert.ok(data.mine.madeIt.includes(recipeId));
    const question = data.questions.find((x) => x.id === q.data.question.id);
    assert.equal(question.answers[0].text, 'Yes!');
  });

  test('mark all read is private, repeatable and leaves newer activity unread', async () => {
    const path = '/api/me/notifications';
    const inbox = async (as) => (await call('GET', path, { as })).data;
    const mark = (as, through) => call('PUT', path + '/read-all', { as, body: { through } });
    assert.equal((await mark()).status, 401);
    assert.equal((await mark('demo', 'invalid')).status, 400);
    const snapshot = await inbox('demo');
    const other = await inbox('hamza');
    assert.ok(other.some(n => n.kind === 'answers' && !n.read));
    const newer = await call('POST', `/api/recipes/${recipeId}/questions`, { as: 'mod', body: { text: 'How long does it keep?' } });
    assert.equal(newer.status, 201);
    assert.equal((await mark('demo', snapshot[0].notified_at)).status, 200);
    const unread = (await inbox('demo')).filter(n => !n.read);
    assert.deepEqual(unread.map(n => [n.kind, n.id]), [['questions', newer.data.question.id]]);
    for (let i = 0; i < 2; i++) assert.equal((await mark('demo')).status, 200);
    const after = await inbox('demo');
    assert.equal(after.length, snapshot.length + 1);
    assert.ok(after.every(n => n.read));
    assert.deepEqual(await inbox('hamza'), other);
    assert.equal((await mark('hamza')).status, 200);
    assert.ok((await inbox('hamza')).every(n => n.read));
    await call('DELETE', '/api/recipes/questions/' + newer.data.question.id, { as: 'mod' });
  });

  for (const kind of ['reviews', 'questions']) {
    test(kind + ' allow one like per member and group notifications for the author', async () => {
      const getPost = async (as) => (await call('GET', '/api/bootstrap', { as })).data[kind]
        .find((post) => post.recipe === recipeId);
      const { id } = await getPost();
      const path = '/api/recipes/' + kind + '/' + id + '/like';
      const event = kind.slice(0, -1) + 'Likes';
      const read = '/api/me/notifications/' + event + '/' + id;
      const alerts = async (as) => (await call('GET', '/api/me/notifications', { as })).data
        .filter((n) => n.kind === event && n.id === id);
      const like = (as) => call('PUT', path, { as });
      assert.equal((await like()).status, 401);
      assert.equal((await like('hamza')).status, 400);
      assert.equal((await call('PUT', path.replace('/' + id + '/', '/9999999999/'), { as: 'demo' })).status, 404);
      for (const res of await Promise.all([like('demo'), like('demo')])) {
        assert.deepEqual(res.data, { likes: 1, liked: true });
      }
      assert.equal((await call('PUT', read, { as: 'mod' })).status, 404);
      assert.equal((await call('PUT', read, { as: 'hamza' })).status, 200);
      assert.equal((await alerts('hamza'))[0].read, true);
      assert.deepEqual((await like('mod')).data, { likes: 2, liked: true });
      assert.equal((await getPost()).likes, 2);
      assert.equal((await getPost()).liked, false);
      assert.equal((await getPost('demo')).liked, true);
      const grouped = await alerts('hamza');
      assert.equal(grouped.length, 1);
      assert.equal(grouped[0].likes, 2);
      assert.equal(grouped[0].read, false);
      assert.equal((await call('PUT', '/api/me/notifications/read-all', { as: 'hamza' })).status, 200);
      assert.equal((await alerts('hamza'))[0].read, true);
      assert.deepEqual(await alerts('demo'), []);
      for (const as of ['mod', 'mod', 'demo']) {
        assert.deepEqual((await call('DELETE', path, { as })).data, { liked: false, likes: as === 'demo' ? 0 : 1 });
      }
      assert.deepEqual(await alerts('hamza'), []);
      await like('demo');
      assert.equal((await alerts('hamza'))[0].read, true);
    });
  }

  test('review replies are visible, validated, and notify only the reviewer', async () => {
    const review = async () => (await call('GET', '/api/bootstrap')).data.reviews.find((r) => r.recipe === recipeId);
    const path = '/api/recipes/reviews/' + (await review()).id + '/replies';
    const post = (as, text) => call('POST', path, { as, body: { text } });
    const inbox = async (as) => (await call('GET', '/api/me/notifications', { as })).data
      .filter((n) => n.kind === 'replies' && n.recipe === recipeId);
    assert.equal((await post(undefined, 'Hello')).status, 401);
    for (const text of ['  ', 'x'.repeat(501)]) assert.equal((await post('demo', text)).status, 400);
    const response = await post('demo', '  Glad you liked it!  ');
    assert.equal(response.status, 201);
    const { reply } = response.data;
    assert.equal(reply.text, 'Glad you liked it!');
    const own = (await post('hamza', 'Thanks!')).data.reply;
    assert.deepEqual((await review()).replies, [reply, own]);
    assert.deepEqual(await inbox('demo'), []);
    const alerts = await inbox('hamza');
    assert.equal(alerts.length, 1);
    assert.equal(alerts[0].id, reply.id);
    assert.equal(alerts[0].read, false);
    const mark = '/api/me/notifications/replies/' + reply.id;
    assert.equal((await call('PUT', mark, { as: 'demo' })).status, 404);
    assert.equal((await call('PUT', '/api/me/notifications/read-all', { as: 'hamza' })).status, 200);
    assert.equal((await inbox('hamza'))[0].read, true);
    assert.equal((await call('PUT', mark, { as: 'hamza' })).status, 200);
    assert.equal((await inbox('hamza'))[0].read, true);
    const remove = (id, as) => call('DELETE', '/api/recipes/replies/' + id, { as });
    assert.equal((await remove(reply.id, 'hamza')).status, 403);
    assert.equal((await remove(reply.id, 'demo')).status, 200);
    assert.deepEqual(await inbox('hamza'), []);
    assert.equal((await remove(own.id, 'mod')).status, 200);
    assert.deepEqual((await review()).replies, []);
  });

  test('editing a review keeps replies, deleting it clears replies and notifications', async () => {
    const review = (stars) => call('POST', '/api/recipes/' + recipeId + '/reviews', { as: 'mod', body: { stars } });
    const { id } = (await review(4)).data.review;
    const path = '/api/recipes/reviews/' + id;
    const reply = () => call('POST', path + '/replies', { as: 'demo', body: { text: 'How did you cook it?' } });
    const { data } = await reply();
    assert.equal((await review(5)).data.review.id, id);
    const visible = async () => (await call('GET', '/api/me/notifications', { as: 'mod' })).data
      .some((n) => n.kind === 'replies' && n.id === data.reply.id);
    assert.equal(await visible(), true);
    await call('DELETE', path, { as: 'mod' });
    assert.equal(await visible(), false);
    assert.equal((await reply()).status, 404);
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
    const attempts = await Promise.all(['mod', 'admin'].map((as) =>
      call('PATCH', `/api/reports/${report.id}`, { as, body: { action: 'apply' } })));
    assert.deepEqual(attempts.map((result) => result.status).sort(), [200, 400]);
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
