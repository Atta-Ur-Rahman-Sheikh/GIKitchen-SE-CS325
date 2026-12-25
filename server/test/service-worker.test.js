import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../../client/public/sw.js', import.meta.url), 'utf8');

function worker(tabs = []) {
  const events = {};
  const log = [];
  const self = {
    location: { origin: 'https://gikitchen.test' },
    addEventListener: (type, fn) => { events[type] = fn; },
    registration: { showNotification: (name, options) => log.push([name, options.body]) },
    clients: { matchAll: async () => tabs, openWindow: url => log.push(url) },
    navigator: { setAppBadge: count => log.push(count) },
  };
  vm.runInNewContext(source, { self, URL });
  const emit = (type, event) => new Promise((resolve, reject) => {
    events[type]({ ...event, waitUntil: task => task.then(resolve, reject) });
  });
  return { self, log, emit };
}

test('push sets the badge and refreshes the inbox without revealing message text', async () => {
  const tab = { postMessage: msg => log.push(msg) };
  const { log, emit, self } = worker([tab]);
  await emit('push', { data: { json: () => ({ unread: 3, text: 'private' }) } });
  assert.deepEqual(log, [['GIKitchen', 'You have 3 unread notifications.'], 3, 'inbox-updated']);
  delete self.navigator.setAppBadge;
  await emit('push', { data: { json: () => ({ unread: 1 }) } });
  assert.deepEqual(log[3], ['GIKitchen', 'You have a new notification.']);
});

test('a notification tap opens the inbox or focuses an existing app window', async () => {
  const tabs = [];
  const { log, emit } = worker(tabs);
  const notification = { close: () => log.push('closed') };
  await emit('notificationclick', { notification });
  assert.deepEqual(log, ['closed', 'https://gikitchen.test/#/me?inbox=1']);
  tabs.push({ url: 'https://gikitchen.test/#/explore', focus: async () => log.push('focused'),
    postMessage: msg => log.push(msg) });
  await emit('notificationclick', { notification });
  assert.deepEqual(log.slice(2), ['closed', 'focused', 'open-inbox']);
});
