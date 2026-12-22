/**
 * NetLink mock API.
 *
 *   npm run api            start on :4000
 *   npm run api -- --port 5000
 *
 * Implements `docs/API.md` against the in-memory simulation in `db.mjs`. No
 * dependencies on purpose — the backend team should be able to run this with
 * nothing but Node installed, and diff their implementation against it.
 *
 * Two things make it useful rather than decorative:
 *
 *   Latency. Every response is delayed (default 120–420 ms, `MOCK_LATENCY_MIN`
 *   / `MOCK_LATENCY_MAX`). Skeletons and spinners that only ever render against
 *   an instant fixture are never actually tested.
 *
 *   Fault injection. Send `X-Mock-Scenario: <name>` — or append
 *   `?_scenario=<name>` — to force a specific failure. The list is in
 *   `SCENARIOS` below, and `GET /v1/_scenarios` returns it at runtime.
 */

import { createServer } from 'node:http';
import { HttpError } from './http-error.mjs';
import { routes } from './routes.mjs';
import { db } from './db.mjs';

const argv = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};

const PORT = Number(flag('port', process.env.MOCK_PORT ?? 4000));
const LATENCY_MIN = Number(process.env.MOCK_LATENCY_MIN ?? 120);
const LATENCY_MAX = Number(process.env.MOCK_LATENCY_MAX ?? 420);

export const SCENARIOS = {
  'network-error': 'Drop the connection mid-response',
  'slow': 'Add 6 seconds, to exercise timeouts and spinners',
  'server-error': '500 INTERNAL',
  'unauthorized': '401 UNAUTHORIZED, to exercise the refresh path',
  'rate-limited': '429 RATE_LIMITED with Retry-After',
  'payment-declined': 'Orders fail at the payment step',
  'payment-pending': 'Orders never leave awaitingPayment',
  'insufficient-balance': 'Supplier wallet rejects every debit',
  'delivery-failed': 'Every distribution recipient fails',
  'otp-invalid': 'Reject every OTP code',
  'maintenance': '503 SERVICE_UNAVAILABLE',
  'upgrade-required': '426 UPGRADE_REQUIRED',
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function matchRoute(method, pathname) {
  for (const route of routes) {
    if (route.method !== method) continue;
    const routeParts = route.path.split('/').filter(Boolean);
    const pathParts = pathname.split('/').filter(Boolean);
    if (routeParts.length !== pathParts.length) continue;

    const params = {};
    let matched = true;
    for (let i = 0; i < routeParts.length; i += 1) {
      const expected = routeParts[i];
      if (expected.startsWith(':')) {
        params[expected.slice(1)] = decodeURIComponent(pathParts[i]);
      } else if (expected !== pathParts[i]) {
        matched = false;
        break;
      }
    }
    if (matched) return { route, params };
  }
  return null;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve(undefined);
      try {
        resolve(JSON.parse(raw));
      } catch (error) {
        reject(error);
      }
    });
    req.on('error', reject);
  });
}

function send(res, status, body, headers = {}) {
  const payload = body === undefined ? '' : JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Allow-Methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS',
    ...headers,
  });
  res.end(payload);
}

function fail(res, status, code, message, extra = {}) {
  send(res, status, { error: { code, message, ...extra } }, extra.retryAfter ? { 'Retry-After': String(extra.retryAfter) } : {});
}

/**
 * Scenarios that short-circuit before the handler runs. The ones that change
 * business outcomes rather than transport (payment-declined, delivery-failed)
 * are handled inside `routes.mjs` instead, where the state lives.
 */
async function applyTransportScenario(scenario, res) {
  switch (scenario) {
    case 'network-error':
      res.destroy();
      return true;
    case 'slow':
      await sleep(6000);
      return false;
    case 'server-error':
      fail(res, 500, 'INTERNAL', 'Something went wrong on our side');
      return true;
    case 'unauthorized':
      fail(res, 401, 'UNAUTHORIZED', 'Your session has expired');
      return true;
    case 'rate-limited':
      fail(res, 429, 'RATE_LIMITED', 'Too many requests', { retryAfter: 5 });
      return true;
    case 'maintenance':
      fail(res, 503, 'SERVICE_UNAVAILABLE', 'NetLink is briefly unavailable');
      return true;
    case 'upgrade-required':
      fail(res, 426, 'UPGRADE_REQUIRED', 'Please update NetLink to continue');
      return true;
    default:
      return false;
  }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host ?? 'localhost'}`);
  const started = Date.now();

  if (req.method === 'OPTIONS') return send(res, 204);

  const scenario = req.headers['x-mock-scenario'] ?? url.searchParams.get('_scenario') ?? undefined;

  try {
    if (await applyTransportScenario(scenario, res)) return;

    await sleep(LATENCY_MIN + Math.random() * (LATENCY_MAX - LATENCY_MIN));

    if (url.pathname === '/v1/_scenarios') {
      return send(res, 200, { scenarios: SCENARIOS });
    }
    if (url.pathname === '/v1/_reset') {
      // Handy from a test: throws away issued cards and orders.
      db.orders.clear();
      db.quotes.clear();
      db.idempotency.clear();
      return send(res, 200, { ok: true });
    }

    const match = matchRoute(req.method, url.pathname);
    if (!match) {
      return fail(res, 404, 'NOT_FOUND', `No route for ${req.method} ${url.pathname}`);
    }

    const body = ['POST', 'PATCH', 'PUT'].includes(req.method)
      ? await readBody(req).catch(() => {
          throw new HttpError(400, 'BAD_REQUEST', 'Body was not valid JSON');
        })
      : undefined;

    const result = await match.route.handler({
      params: match.params,
      query: Object.fromEntries(url.searchParams),
      body,
      headers: req.headers,
      scenario,
      locale: String(req.headers['accept-language'] ?? 'en').startsWith('ar') ? 'ar' : 'en',
    });

    send(res, result === undefined ? 204 : 200, result);
  } catch (error) {
    if (error instanceof HttpError) {
      fail(res, error.status, error.code, error.message, error.extra);
    } else {
      console.error(error);
      fail(res, 500, 'INTERNAL', error.message ?? 'Unexpected error');
    }
  } finally {
    const ms = Date.now() - started;
    const tag = scenario ? ` [${scenario}]` : '';
    console.log(`${req.method} ${url.pathname}${tag} — ${ms}ms`);
  }
});

server.listen(PORT, () => {
  console.log(`\n  NetLink mock API  →  http://localhost:${PORT}/v1`);
  console.log(`  Latency           →  ${LATENCY_MIN}–${LATENCY_MAX}ms`);
  console.log(`  Scenarios         →  GET /v1/_scenarios`);
  console.log(`  Sign in as        →  +967730000001 (customer) · +967712345678 (supplier)`);
  console.log(`  OTP               →  123456 (any password is accepted)\n`);
});
