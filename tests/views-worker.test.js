'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

function createMockD1() {
  const pageViews = new Map();
  const dedup = new Map();

  return {
    pageViews,
    dedup,
    prepare(sql) {
      let params = [];
      return {
        bind(...args) {
          params = args;
          return this;
        },
        async run() {
          const normalized = sql.replace(/\s+/g, ' ').trim();
          if (normalized.startsWith('CREATE TABLE') || normalized.startsWith('CREATE INDEX')) {
            return { success: true };
          }
          if (normalized.startsWith('INSERT INTO view_dedup')) {
            dedup.set(params[0], params[1]);
            return { success: true };
          }
          if (normalized.startsWith('INSERT INTO page_views')) {
            const key = params[0];
            const prev = pageViews.get(key) || 0;
            pageViews.set(key, prev + 1);
            return { success: true };
          }
          if (normalized.startsWith('DELETE FROM view_dedup')) {
            const now = params[0];
            for (const [k, exp] of dedup.entries()) {
              if (exp < now) dedup.delete(k);
            }
            return { success: true };
          }
          throw new Error(`Unexpected SQL run: ${normalized}`);
        },
        async first() {
          const normalized = sql.replace(/\s+/g, ' ').trim();
          if (normalized.startsWith('SELECT views FROM page_views WHERE path = ?')) {
            return pageViews.has(params[0]) ? { views: pageViews.get(params[0]) } : null;
          }
          if (normalized.startsWith('SELECT expires_at FROM view_dedup WHERE dedup_key = ?')) {
            return dedup.has(params[0]) ? { expires_at: dedup.get(params[0]) } : null;
          }
          throw new Error(`Unexpected SQL first: ${normalized}`);
        },
        async all() {
          const normalized = sql.replace(/\s+/g, ' ').trim();
          if (normalized.startsWith('SELECT path, views FROM page_views WHERE path IN')) {
            const results = [];
            for (const p of params) {
              if (pageViews.has(p)) results.push({ path: p, views: pageViews.get(p) });
            }
            return { results };
          }
          throw new Error(`Unexpected SQL all: ${normalized}`);
        },
      };
    },
  };
}

async function loadWorker() {
  const url = pathToFileURL(path.join(__dirname, '..', 'worker', 'index.js')).href;
  return import(url);
}

test('normalizePath cleans slashes, query strings, and index.html, and rejects /api paths', async () => {
  const { normalizePath } = await loadWorker();
  assert.equal(normalizePath('/edgetunnel-workers-guide/'), '/edgetunnel-workers-guide');
  assert.equal(normalizePath('edgetunnel-workers-guide?foo=1#bar'), '/edgetunnel-workers-guide');
  assert.equal(normalizePath('/2025/01/12/hexo/index.html'), '/2025/01/12/hexo');
  assert.equal(normalizePath('/'), '/');
  assert.equal(normalizePath('/api/views'), null);
  assert.equal(normalizePath(''), null);
});

test('POST /api/views increments once per visitor within dedup window and skips bots', async () => {
  const { default: worker, resetSchemaState } = await loadWorker();
  resetSchemaState();
  const db = createMockD1();
  const env = { DB: db };

  const makePost = (ip, ua, postPath = '/edgetunnel-workers-guide') =>
    new Request('https://blog.heyyao.com/api/views', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'https://blog.heyyao.com',
        'cf-connecting-ip': ip,
        'user-agent': ua,
      },
      body: JSON.stringify({ path: postPath }),
    });

  // First human visit counts
  const r1 = await worker.fetch(makePost('1.2.3.4', 'Mozilla/5.0 Chrome/120'), env);
  assert.equal(r1.status, 200);
  assert.deepEqual(await r1.json(), {
    configured: true,
    path: '/edgetunnel-workers-guide',
    views: 1,
    counted: true,
  });

  // Same visitor within 30 minutes is deduplicated
  const r2 = await worker.fetch(makePost('1.2.3.4', 'Mozilla/5.0 Chrome/120'), env);
  assert.deepEqual(await r2.json(), {
    configured: true,
    path: '/edgetunnel-workers-guide',
    views: 1,
    counted: false,
  });

  // Different visitor increments
  const r3 = await worker.fetch(makePost('5.6.7.8', 'Mozilla/5.0 Safari/17'), env);
  assert.deepEqual(await r3.json(), {
    configured: true,
    path: '/edgetunnel-workers-guide',
    views: 2,
    counted: true,
  });

  // Bot visit does not increment
  const rBot = await worker.fetch(makePost('9.9.9.9', 'Googlebot/2.1'), env);
  assert.deepEqual(await rBot.json(), {
    configured: true,
    path: '/edgetunnel-workers-guide',
    views: 2,
    counted: false,
  });

  // Batch GET returns all requested paths
  const rGet = await worker.fetch(
    new Request('https://blog.heyyao.com/api/views?paths=/edgetunnel-workers-guide,/unvisited'),
    env
  );
  assert.equal(rGet.status, 200);
  assert.deepEqual(await rGet.json(), {
    configured: true,
    views: {
      '/edgetunnel-workers-guide': 2,
      '/unvisited': 0,
    },
  });
});

test('Worker rejects cross-origin POST, falls back gracefully without DB, and delegates static assets', async () => {
  const { default: worker } = await loadWorker();

  // Cross-origin POST rejected
  const rCross = await worker.fetch(
    new Request('https://blog.heyyao.com/api/views', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'https://evil.example.com',
      },
      body: JSON.stringify({ path: '/test' }),
    }),
    {}
  );
  assert.equal(rCross.status, 403);

  // Missing DB returns configured: false instead of 500
  const rNoDb = await worker.fetch(
    new Request('https://blog.heyyao.com/api/views?paths=/test'),
    {}
  );
  assert.equal(rNoDb.status, 200);
  assert.deepEqual(await rNoDb.json(), { configured: false, views: {} });

  // Non-API path delegates to ASSETS
  let assetFetched = false;
  const rAsset = await worker.fetch(new Request('https://blog.heyyao.com/deployment.json'), {
    ASSETS: {
      async fetch() {
        assetFetched = true;
        return new Response('{"ok":true}', { status: 200 });
      },
    },
  });
  assert.equal(assetFetched, true);
  assert.equal(rAsset.status, 200);
});
