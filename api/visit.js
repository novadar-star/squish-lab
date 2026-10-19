/**
 * Visitor + squish counter (Vercel Function).
 *
 *   GET  /api/visit                          → { visitors, squishes }
 *   POST /api/visit { first, squishes }      → counts a new visitor (once per device) and
 *                                               adds a batch of squishes, then returns the totals
 *
 * Storage: Upstash Redis over its REST API, connected through Vercel → Storage.
 * Vercel injects KV_REST_API_URL / KV_REST_API_TOKEN (or UPSTASH_REDIS_REST_*).
 * Without them it answers { connected: false } and the site just hides the counter.
 */
const MAX_BATCH = 300; // squishes accepted per request (someone squishing very fast sends ~10/s)

const config = () => ({
  url: process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN,
});

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

/** Runs Redis commands in one round trip. */
async function redis(commands, { url, token }, fetchImpl = fetch) {
  const res = await fetchImpl(`${url}/pipeline`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(commands),
  });
  if (!res.ok) throw new Error(`redis ${res.status}`);
  return (await res.json()).map((r) => Number(r.result ?? 0));
}

export async function handle(request, env = config(), fetchImpl = fetch) {
  if (!env.url || !env.token) return json({ connected: false }); // 200, so browsers don't log an error
  try {
    if (request.method === 'GET') {
      const [visitors, squishes] = await redis([['GET', 'visitors'], ['GET', 'squishes']], env, fetchImpl);
      return json({ visitors, squishes });
    }
    if (request.method === 'POST') {
      let body = {};
      try { body = await request.json(); } catch { /* empty or not JSON: treat as nothing to add */ }
      const add = Math.max(0, Math.min(MAX_BATCH, Math.floor(Number(body.squishes) || 0)));
      const [visitors, squishes] = await redis([
        body.first === true ? ['INCR', 'visitors'] : ['GET', 'visitors'],
        ['INCRBY', 'squishes', add],
      ], env, fetchImpl);
      return json({ visitors, squishes });
    }
    return json({ error: 'method not allowed' }, 405);
  } catch {
    return json({ error: 'counter unavailable' }, 502);
  }
}

export const GET = (request) => handle(request);
export const POST = (request) => handle(request);
