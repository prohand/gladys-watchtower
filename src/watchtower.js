// -----------------------------------------------------------------------------
// Watchtower HTTP API client (local network only).
//
// Watchtower (containrrr/watchtower and its forks) exposes a small HTTP API on
// port 8080 of its container, every route guarded by a bearer token
// (WATCHTOWER_HTTP_API_TOKEN):
//   - GET  /v1/metrics : Prometheus metrics, enabled by WATCHTOWER_HTTP_API_METRICS
//   - POST /v1/update  : run an update now, enabled by WATCHTOWER_HTTP_API_UPDATE;
//                        `?image=a,b` restricts it to some images. The answer
//                        only comes back once the update is over (image pulls
//                        included), so it can take minutes.
//
// The `fetch` implementation is injectable: the tests pass a fake Watchtower
// and never touch the network.
// -----------------------------------------------------------------------------

export const WATCHTOWER_ERRORS = {
  NOT_CONFIGURED: 'not_configured',
  UNAUTHORIZED: 'unauthorized',
  API_DISABLED: 'api_disabled',
  NOT_WATCHTOWER: 'not_watchtower',
  TIMEOUT: 'timeout',
  UNREACHABLE: 'unreachable',
  HTTP_ERROR: 'http_error',
};

export class WatchtowerError extends Error {
  constructor(code, message, status) {
    super(message);
    this.name = 'WatchtowerError';
    this.code = code;
    this.status = status;
  }
}

// Metrics names published by Watchtower (pkg/metrics).
const METRIC_NAMES = {
  scanned: 'watchtower_containers_scanned',
  updated: 'watchtower_containers_updated',
  failed: 'watchtower_containers_failed',
  scansTotal: 'watchtower_scans_total',
  scansSkipped: 'watchtower_scans_skipped',
};

const METRICS_TIMEOUT_MS = 10_000;
// An update pulls images and recreates containers: give it a generous bound,
// the callers decide how long they wait for it (see src/monitor.js).
const UPDATE_TIMEOUT_MS = 30 * 60 * 1000;

/**
 * Parse the Prometheus text exposition format into `{ name: value }`. Only
 * the unlabelled samples are kept: the Watchtower ones carry no label.
 */
export function parseMetrics(text) {
  const values = {};
  for (const rawLine of String(text).split('\n')) {
    const line = rawLine.trim();
    if (line === '' || line.startsWith('#')) {
      continue;
    }
    const match = line.match(/^([a-zA-Z_:][a-zA-Z0-9_:]*)(\{[^}]*\})?\s+(\S+)/);
    if (!match || match[2] !== undefined) {
      continue;
    }
    const value = Number(match[3]);
    if (Number.isFinite(value) && !(match[1] in values)) {
      values[match[1]] = value;
    }
  }
  return values;
}

/**
 * Turn the raw metrics into the Watchtower figures. Throws when none of the
 * Watchtower metrics is there: the address points to another service.
 */
export function toWatchtowerMetrics(values) {
  const names = Object.values(METRIC_NAMES);
  if (!names.some((name) => name in values)) {
    throw new WatchtowerError(
      WATCHTOWER_ERRORS.NOT_WATCHTOWER,
      'The answer holds no Watchtower metric: check the address.',
    );
  }
  const metrics = {};
  for (const [key, name] of Object.entries(METRIC_NAMES)) {
    metrics[key] = Math.max(0, Math.round(values[name] ?? 0));
  }
  return metrics;
}

/** Split "nginx, redis:7" into ['nginx', 'redis:7'] (commas, spaces, newlines). */
export function parseImages(raw) {
  if (Array.isArray(raw)) {
    return raw.flatMap(parseImages);
  }
  return String(raw ?? '')
    .split(/[\s,]+/)
    .map((image) => image.trim())
    .filter((image) => image !== '');
}

/**
 * @param {{ url: string, api_token: string }} config normalized config
 * @param {{ fetch?: typeof fetch }} [options]
 */
export function createWatchtowerClient(config, { fetch = globalThis.fetch } = {}) {
  async function request(method, path, { query, timeoutMs }) {
    if (!config.url || !config.api_token) {
      throw new WatchtowerError(
        WATCHTOWER_ERRORS.NOT_CONFIGURED,
        'Enter the Watchtower address and API token.',
      );
    }
    // Plain concatenation keeps a reverse-proxy base path (http://host/watchtower).
    const url = new URL(`${config.url}${path}`);
    for (const [key, value] of Object.entries(query ?? {})) {
      url.searchParams.set(key, value);
    }
    let response;
    try {
      response = await fetch(url, {
        method,
        headers: { Authorization: `Bearer ${config.api_token}` },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
        throw new WatchtowerError(WATCHTOWER_ERRORS.TIMEOUT, 'Watchtower did not answer in time.');
      }
      // Never echo the request (it carries the token): the cause is enough.
      throw new WatchtowerError(
        WATCHTOWER_ERRORS.UNREACHABLE,
        `Watchtower is unreachable (${err?.cause?.code ?? err?.message ?? 'network error'}).`,
      );
    }
    if (response.status === 401 || response.status === 403) {
      throw new WatchtowerError(
        WATCHTOWER_ERRORS.UNAUTHORIZED,
        'Watchtower refused the API token.',
        response.status,
      );
    }
    if (response.status === 404) {
      throw new WatchtowerError(
        WATCHTOWER_ERRORS.API_DISABLED,
        `Watchtower does not serve ${path}: enable it on the Watchtower side.`,
        response.status,
      );
    }
    if (!response.ok) {
      throw new WatchtowerError(
        WATCHTOWER_ERRORS.HTTP_ERROR,
        `Watchtower answered HTTP ${response.status}.`,
        response.status,
      );
    }
    return response.text();
  }

  return {
    /** Read the current Watchtower figures. */
    async getMetrics() {
      const text = await request('GET', '/v1/metrics', { timeoutMs: METRICS_TIMEOUT_MS });
      return toWatchtowerMetrics(parseMetrics(text));
    },

    /**
     * Run an update and resolve once Watchtower is done. Without images, every
     * monitored container is checked; Watchtower skips the request when an
     * update of all containers is already running.
     */
    async update(images = []) {
      const query = images.length > 0 ? { image: images.join(',') } : undefined;
      await request('POST', '/v1/update', { query, timeoutMs: UPDATE_TIMEOUT_MS });
    },
  };
}
