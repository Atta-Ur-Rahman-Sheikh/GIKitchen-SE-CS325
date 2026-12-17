// Cloudflare Workers entry point. Static files (client/dist) are served by Cloudflare directly;
// only /api/* reaches this code. See wrangler.jsonc in the project root.
import { httpServerHandler } from 'cloudflare:node';

const PORT = 8787;
const handler = httpServerHandler({ port: PORT });

// The app is loaded on the first request: some middleware starts timers when created,
// which Workers only allow inside a request.
let ready;
const start = () => (ready ??= import('./app.js')
  .then(({ createApp }) => { createApp().listen(PORT); })
  .catch((error) => {
    // A transient startup error must not poison all future requests on this isolate.
    ready = undefined;
    throw error;
  }));

export default {
  async fetch(request, env, ctx) {
    await start();
    return handler.fetch(request, env, ctx);
  },

  // Daily ping so a free Supabase project never counts as inactive and gets paused.
  async scheduled(event, env, ctx) {
    const { query, withOwnPool } = await import('./db.js');
    ctx.waitUntil(withOwnPool(() => query('SELECT 1')));
  },
};
