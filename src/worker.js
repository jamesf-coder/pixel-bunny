// Cloudflare Worker entry for Pixel Bunny.
//
// The game itself is static: ./public is uploaded as Workers static assets
// (binding ASSETS, see wrangler.toml). Requests that match a real file are
// served by Cloudflare without ever reaching this script. Anything else lands
// here: /api/leaderboard is answered from the KV binding LEADERBOARD, and any
// other path falls through to the asset store so its normal 404 comes back.

import { handleLeaderboard } from './api/leaderboard.js';

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/leaderboard') return handleLeaderboard(request, env);
    // Test shortcut: /internal/lvl5 serves the game page, which reads the level
    // number out of the URL and boots straight into it.
    if (/^\/internal\/lvl\d+\/?$/i.test(pathname) && env && env.ASSETS) {
      const index = new URL('/', request.url).toString();
      return env.ASSETS.fetch(new Request(index, { method: request.method, headers: request.headers }));
    }
    if (env && env.ASSETS) return env.ASSETS.fetch(request);
    return new Response('Not found', { status: 404 });
  },
};
