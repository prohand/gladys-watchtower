// -----------------------------------------------------------------------------
// Integration configuration.
//
// The configuration is filled in by the user in Gladys, from the `config_schema`
// declared in `gladys-assistant-integration.json`. The SDK fetches it
// (`gladys.getConfig()`) and notifies every change (`gladys.onConfigUpdated()`).
//
// This module only provides defaults and normalizes the received object, so the
// rest of the code never has to deal with `undefined` or a stray trailing slash.
// -----------------------------------------------------------------------------

// Bounds of the refresh interval, in seconds (same as the manifest min/max).
export const POLL_FREQUENCY_MIN = 60;
export const POLL_FREQUENCY_MAX = 3600;

// Defaults: they MUST stay consistent with the `default` values declared in the
// `config_schema` of the manifest (checked by test/manifest.test.js).
export const DEFAULT_CONFIG = {
  // Base URL of the Watchtower HTTP API, e.g. http://192.168.1.10:8080.
  url: '',
  // Value of WATCHTOWER_HTTP_API_TOKEN on the Watchtower side.
  api_token: '',
  // Seconds between two reads of the Watchtower metrics.
  poll_frequency: 300,
};

function normalizeUrl(raw) {
  const url = String(raw ?? '').trim();
  if (url === '') {
    return '';
  }
  // A bare "192.168.1.10:8080" is the most common typo: Watchtower serves
  // plain HTTP unless a reverse proxy sits in front of it.
  const withScheme = /^https?:\/\//i.test(url) ? url : `http://${url}`;
  return withScheme.replace(/\/+$/, '');
}

function normalizePollFrequency(raw) {
  const value = Number(raw ?? DEFAULT_CONFIG.poll_frequency);
  if (!Number.isFinite(value)) {
    return DEFAULT_CONFIG.poll_frequency;
  }
  return Math.min(POLL_FREQUENCY_MAX, Math.max(POLL_FREQUENCY_MIN, Math.round(value)));
}

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  return {
    ...DEFAULT_CONFIG,
    ...raw,
    url: normalizeUrl(raw.url),
    api_token: String(raw.api_token ?? '').trim(),
    poll_frequency: normalizePollFrequency(raw.poll_frequency),
  };
}

/** True once the user filled in what the integration needs to reach Watchtower. */
export function isConfigured(config) {
  return config.url !== '' && config.api_token !== '';
}
