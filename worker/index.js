const DEDUP_WINDOW_SECONDS = 30 * 60;
const MAX_BATCH_PATHS = 50;
const MAX_PATH_LENGTH = 256;

const BOT_UA_PATTERN =
  /bot|crawl|spider|slurp|mediapartners|facebookexternalhit|bingpreview|lighthouse|pagespeed|headless|phantom|puppeteer|playwright|curl|wget|python-requests|go-http-client|axios|node-fetch|postman|insomnia/i;

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS page_views (
    path TEXT PRIMARY KEY,
    views INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS view_dedup (
    dedup_key TEXT PRIMARY KEY,
    expires_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_view_dedup_expires ON view_dedup (expires_at)`,
];

let schemaInitialized = false;

export function resetSchemaState() {
  schemaInitialized = false;
}

export function normalizePath(raw) {
  if (typeof raw !== 'string') return null;
  let value = raw.trim();
  if (!value) return null;

  // Strip scheme/host if a full URL was passed, keeping only pathname.
  if (/^https?:\/\//i.test(value)) {
    try {
      value = new URL(value).pathname;
    } catch {
      return null;
    }
  }

  value = value.split('#')[0].split('?')[0];
  try {
    value = decodeURIComponent(value);
  } catch {
    return null;
  }

  if (!value.startsWith('/')) value = `/${value}`;
  value = value.replace(/\/{2,}/g, '/');
  value = value.replace(/\/index\.html$/i, '/');
  if (value.length > 1 && value.endsWith('/')) {
    value = value.slice(0, -1);
  }

  if (!value || value.length > MAX_PATH_LENGTH) return null;
  if (value === '/api' || value.startsWith('/api/')) return null;
  if (/[\x00-\x1f\x7f]/.test(value)) return null;
  return value;
}

export function isBotUserAgent(userAgent) {
  if (!userAgent || typeof userAgent !== 'string') return true;
  return BOT_UA_PATTERN.test(userAgent);
}

async function sha256Hex(input) {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

async function ensureSchema(db) {
  if (schemaInitialized) return;
  for (const sql of SCHEMA_STATEMENTS) {
    await db.prepare(sql).run();
  }
  schemaInitialized = true;
}

async function getViewCount(db, path) {
  const row = await db
    .prepare('SELECT views FROM page_views WHERE path = ?')
    .bind(path)
    .first();
  return row ? Number(row.views) : 0;
}

async function handleGetViews(request, env) {
  if (!env?.DB) {
    const url = new URL(request.url);
    if (url.searchParams.has('paths')) {
      return jsonResponse({ configured: false, views: {} });
    }
    return jsonResponse({ configured: false, views: null });
  }

  await ensureSchema(env.DB);
  const url = new URL(request.url);
  const pathsParam = url.searchParams.get('paths');

  if (pathsParam !== null) {
    const rawList = pathsParam.split(',').slice(0, MAX_BATCH_PATHS);
    const normalized = [];
    const seen = new Set();
    for (const item of rawList) {
      const clean = normalizePath(item);
      if (clean && !seen.has(clean)) {
        seen.add(clean);
        normalized.push(clean);
      }
    }

    if (normalized.length === 0) {
      return jsonResponse({ configured: true, views: {} });
    }

    const placeholders = normalized.map(() => '?').join(', ');
    const result = await env.DB
      .prepare(`SELECT path, views FROM page_views WHERE path IN (${placeholders})`)
      .bind(...normalized)
      .all();

    const views = Object.fromEntries(normalized.map(p => [p, 0]));
    for (const row of result.results || []) {
      views[row.path] = Number(row.views);
    }
    return jsonResponse({ configured: true, views });
  }

  const singlePath = normalizePath(url.searchParams.get('path') || '');
  if (!singlePath) {
    return jsonResponse({ error: 'Invalid path' }, 400);
  }

  const views = await getViewCount(env.DB, singlePath);
  return jsonResponse({ configured: true, path: singlePath, views });
}

async function handlePostView(request, env) {
  const url = new URL(request.url);
  const origin = request.headers.get('origin');
  if (origin && origin !== url.origin) {
    return jsonResponse({ error: 'Cross-origin requests are not allowed' }, 403);
  }

  let rawPath = url.searchParams.get('path');
  if (!rawPath) {
    try {
      const body = await request.json();
      rawPath = body?.path;
    } catch {
      return jsonResponse({ error: 'Invalid JSON body' }, 400);
    }
  }

  const cleanPath = normalizePath(rawPath);
  if (!cleanPath) {
    return jsonResponse({ error: 'Invalid path' }, 400);
  }

  if (!env?.DB) {
    return jsonResponse({ configured: false, path: cleanPath, views: null, counted: false });
  }

  await ensureSchema(env.DB);
  const userAgent = request.headers.get('user-agent') || '';
  if (isBotUserAgent(userAgent)) {
    const views = await getViewCount(env.DB, cleanPath);
    return jsonResponse({ configured: true, path: cleanPath, views, counted: false });
  }

  const now = Math.floor(Date.now() / 1000);
  const clientIp =
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown';
  const dedupKey = await sha256Hex(`${clientIp}|${userAgent}|${cleanPath}`);

  const existing = await env.DB
    .prepare('SELECT expires_at FROM view_dedup WHERE dedup_key = ?')
    .bind(dedupKey)
    .first();

  if (existing && Number(existing.expires_at) > now) {
    const views = await getViewCount(env.DB, cleanPath);
    return jsonResponse({ configured: true, path: cleanPath, views, counted: false });
  }

  const expiresAt = now + DEDUP_WINDOW_SECONDS;
  await env.DB
    .prepare(
      `INSERT INTO view_dedup (dedup_key, expires_at) VALUES (?, ?)
       ON CONFLICT(dedup_key) DO UPDATE SET expires_at = excluded.expires_at`
    )
    .bind(dedupKey, expiresAt)
    .run();

  await env.DB
    .prepare(
      `INSERT INTO page_views (path, views, updated_at) VALUES (?, 1, ?)
       ON CONFLICT(path) DO UPDATE SET views = views + 1, updated_at = excluded.updated_at`
    )
    .bind(cleanPath, now)
    .run();

  // Opportunistic cleanup of expired dedup records.
  await env.DB.prepare('DELETE FROM view_dedup WHERE expires_at < ?').bind(now).run();

  const views = await getViewCount(env.DB, cleanPath);
  return jsonResponse({ configured: true, path: cleanPath, views, counted: true });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api/views') {
      try {
        if (request.method === 'GET') return await handleGetViews(request, env);
        if (request.method === 'POST') return await handlePostView(request, env);
        return jsonResponse({ error: 'Method not allowed' }, 405);
      } catch (error) {
        schemaInitialized = false;
        console.error('Views API error:', error);
        return jsonResponse({ error: 'Internal server error' }, 500);
      }
    }

    if (env?.ASSETS && typeof env.ASSETS.fetch === 'function') {
      return env.ASSETS.fetch(request);
    }
    return new Response('Not Found', { status: 404 });
  },
};
