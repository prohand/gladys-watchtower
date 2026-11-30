import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig } from '../src/config.js';
import {
  createWatchtowerClient,
  parseImages,
  parseMetrics,
  toWatchtowerMetrics,
  WATCHTOWER_ERRORS,
} from '../src/watchtower.js';
import { createFakeWatchtower, TOKEN, URL_BASE } from './helpers/fake-watchtower.js';

const config = normalizeConfig({ url: URL_BASE, api_token: TOKEN });

test('parseMetrics keeps the unlabelled samples and skips comments', () => {
  const values = parseMetrics(
    [
      '# HELP watchtower_scans_total Number of scans',
      '# TYPE watchtower_scans_total counter',
      'watchtower_scans_total 42',
      'watchtower_containers_scanned 7',
      'http_requests{code="200"} 3',
      'garbage',
      'watchtower_containers_failed NaN',
    ].join('\n'),
  );
  assert.deepEqual(values, { watchtower_scans_total: 42, watchtower_containers_scanned: 7 });
});

test('toWatchtowerMetrics maps the names and defaults a missing metric to 0', () => {
  assert.deepEqual(
    toWatchtowerMetrics({ watchtower_scans_total: 4, watchtower_containers_updated: 2 }),
    {
      scanned: 0,
      updated: 2,
      failed: 0,
      scansTotal: 4,
      scansSkipped: 0,
    },
  );
});

test('toWatchtowerMetrics refuses an answer without any Watchtower metric', () => {
  assert.throws(() => toWatchtowerMetrics({ go_goroutines: 3 }), {
    code: WATCHTOWER_ERRORS.NOT_WATCHTOWER,
  });
});

test('parseImages splits on commas, spaces and newlines', () => {
  assert.deepEqual(parseImages(' nginx, redis:7\nghcr.io/a/b ,, '), [
    'nginx',
    'redis:7',
    'ghcr.io/a/b',
  ]);
  assert.deepEqual(parseImages(undefined), []);
  assert.deepEqual(parseImages(['a, b', 'c']), ['a', 'b', 'c']);
});

test('getMetrics reads /v1/metrics with the bearer token', async () => {
  const watchtower = createFakeWatchtower();
  const client = createWatchtowerClient(config, { fetch: watchtower.fetch });
  assert.deepEqual(await client.getMetrics(), {
    scanned: 5,
    updated: 0,
    failed: 0,
    scansTotal: 3,
    scansSkipped: 0,
  });
  assert.deepEqual(watchtower.state.requests[0], {
    method: 'GET',
    path: '/v1/metrics',
    query: {},
    authorization: `Bearer ${TOKEN}`,
  });
});

test('a reverse-proxy base path is kept', async () => {
  const seen = [];
  const client = createWatchtowerClient(
    normalizeConfig({ url: 'https://proxy.lan/watchtower/', api_token: TOKEN }),
    {
      fetch: async (url) => {
        seen.push(String(url));
        return new Response('watchtower_scans_total 1');
      },
    },
  );
  await client.getMetrics();
  assert.deepEqual(seen, ['https://proxy.lan/watchtower/v1/metrics']);
});

test('update POSTs /v1/update, restricted to the given images', async () => {
  const watchtower = createFakeWatchtower();
  const client = createWatchtowerClient(config, { fetch: watchtower.fetch });
  await client.update(['nginx', 'redis']);
  await client.update();
  assert.deepEqual(
    watchtower.state.requests.map(({ method, path, query }) => ({ method, path, query })),
    [
      { method: 'POST', path: '/v1/update', query: { image: 'nginx,redis' } },
      { method: 'POST', path: '/v1/update', query: {} },
    ],
  );
});

test('errors are classified, and never carry the token', async () => {
  const watchtower = createFakeWatchtower();
  const client = createWatchtowerClient(config, { fetch: watchtower.fetch });
  const cases = [
    [() => (watchtower.state.token = 'other'), WATCHTOWER_ERRORS.UNAUTHORIZED],
    [() => (watchtower.state.metricsEnabled = false), WATCHTOWER_ERRORS.API_DISABLED],
    [() => (watchtower.state.down = true), WATCHTOWER_ERRORS.UNREACHABLE],
  ];
  for (const [breakIt, code] of cases) {
    const fresh = createFakeWatchtower();
    Object.assign(watchtower.state, fresh.state, { requests: [] });
    breakIt();
    await assert.rejects(client.getMetrics(), (err) => {
      assert.equal(err.code, code);
      assert.ok(!err.message.includes(TOKEN));
      return true;
    });
  }
});

test('an HTTP error and a timeout are reported as such', async () => {
  const failing = createWatchtowerClient(config, {
    fetch: async () => new Response('boom', { status: 500 }),
  });
  await assert.rejects(failing.getMetrics(), { code: WATCHTOWER_ERRORS.HTTP_ERROR, status: 500 });
  const slow = createWatchtowerClient(config, {
    fetch: async () => {
      throw new DOMException('The operation timed out.', 'TimeoutError');
    },
  });
  await assert.rejects(slow.getMetrics(), { code: WATCHTOWER_ERRORS.TIMEOUT });
});

test('nothing is requested before the configuration is filled in', async () => {
  const watchtower = createFakeWatchtower();
  const client = createWatchtowerClient(normalizeConfig(), { fetch: watchtower.fetch });
  await assert.rejects(client.getMetrics(), { code: WATCHTOWER_ERRORS.NOT_CONFIGURED });
  assert.equal(watchtower.state.requests.length, 0);
});
