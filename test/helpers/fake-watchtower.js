// A fake Watchtower HTTP API, served through an injected `fetch`: the tests
// never touch the network. It mimics the containrrr/watchtower routes:
// bearer token on every route, /v1/metrics in the Prometheus text format,
// /v1/update answering once the (simulated) update is over.

export const TOKEN = 'test-token';
export const URL_BASE = 'http://watchtower.test:8080';

const METRIC_LINES = [
  ['watchtower_containers_scanned', 'gauge', 'scanned'],
  ['watchtower_containers_updated', 'gauge', 'updated'],
  ['watchtower_containers_failed', 'gauge', 'failed'],
  ['watchtower_scans_total', 'counter', 'scansTotal'],
  ['watchtower_scans_skipped', 'counter', 'scansSkipped'],
];

function render(metrics) {
  return [
    '# HELP go_goroutines Number of goroutines that currently exist.',
    '# TYPE go_goroutines gauge',
    'go_goroutines 12',
    'promhttp_metric_handler_requests_total{code="200"} 3',
    ...METRIC_LINES.flatMap(([name, type, key]) => [
      `# HELP ${name} Watchtower metric.`,
      `# TYPE ${name} ${type}`,
      `${name} ${metrics[key]}`,
    ]),
    '',
  ].join('\n');
}

export function createFakeWatchtower({
  metrics = { scanned: 5, updated: 0, failed: 0, scansTotal: 3, scansSkipped: 0 },
} = {}) {
  const state = {
    token: TOKEN,
    metrics: { ...metrics },
    // What the next update (API or scheduled) finds.
    nextScan: { scanned: 5, updated: 1, failed: 0 },
    down: false,
    metricsEnabled: true,
    updateEnabled: true,
    holdUpdates: false,
    requests: [],
  };
  const held = [];

  function scan() {
    state.metrics = {
      ...state.metrics,
      ...state.nextScan,
      scansTotal: state.metrics.scansTotal + 1,
    };
  }

  async function fetch(url, init = {}) {
    const target = new URL(url);
    state.requests.push({
      method: init.method ?? 'GET',
      path: target.pathname,
      query: Object.fromEntries(target.searchParams),
      authorization: init.headers?.Authorization,
    });
    if (state.down) {
      const error = new TypeError('fetch failed');
      error.cause = { code: 'ECONNREFUSED' };
      throw error;
    }
    if (init.headers?.Authorization !== `Bearer ${state.token}`) {
      return new Response('Unauthorized\n', { status: 401 });
    }
    if (target.pathname === '/v1/metrics' && state.metricsEnabled) {
      return new Response(render(state.metrics), { status: 200 });
    }
    if (target.pathname === '/v1/update' && state.updateEnabled) {
      if (state.holdUpdates) {
        await new Promise((resolve) => held.push(resolve));
      }
      scan();
      return new Response('', { status: 200 });
    }
    return new Response('404 page not found\n', { status: 404 });
  }

  return {
    fetch,
    state,
    /** Watchtower ran one of its scheduled scans. */
    scan,
    /** Let the held updates finish. */
    release() {
      for (const resolve of held.splice(0)) {
        resolve();
      }
    },
    get heldUpdates() {
      return held.length;
    },
  };
}
