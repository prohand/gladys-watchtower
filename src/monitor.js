// -----------------------------------------------------------------------------
// Watchtower monitor: the integration's single source of truth.
//
// It reads the Watchtower metrics on its own timer, at the interval the user
// chose, and turns each reading into:
//   - the states of the Watchtower device (publishChangedStates);
//   - the connection status shown in the Configuration screen;
//   - the scene triggers: `scan_completed` when Watchtower's scan counter moved
//     since the previous reading, `availability_changed` when Watchtower
//     becomes unreachable or answers again;
//   - a widget refresh nudge when what the widget shows changed.
//
// It also runs the updates the user asks for (manifest action, scene action,
// widget button), waiting a bounded time for Watchtower to finish.
//
// Why its own timer rather than Gladys polling the device: the triggers and
// the widget must work even when the user never adds the device.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { isConfigured, normalizeConfig } from './config.js';
import {
  AVAILABILITY_CHANGED_TRIGGER,
  SCAN_COMPLETED_TRIGGER,
  watchtowerDevice,
} from './devices/watchtower.js';
import { errorMessage } from './messages.js';
import { createWatchtowerClient, WatchtowerError, WATCHTOWER_ERRORS } from './watchtower.js';

const defaultLogger = createLogger({ name: 'monitor' });

// Values of the `result` filter of the `scan_completed` trigger (manifest).
export const SCAN_RESULTS = { NO_UPDATE: 'no_update', UPDATED: 'updated', FAILED: 'failed' };

// Values of the `status` filter of the `availability_changed` trigger (manifest).
export const AVAILABILITY = { ONLINE: 'online', OFFLINE: 'offline' };

// Re-send unchanged counters once in a while, so a stable value stays
// recently dated in Gladys.
const STATE_HEARTBEAT_MS = 30 * 60 * 1000;

const WAIT_TIMED_OUT = Symbol('wait timed out');

/** The `result` of a scan, from the figures of the last one. */
export function scanResult(metrics) {
  if (metrics.failed > 0) {
    return SCAN_RESULTS.FAILED;
  }
  if (metrics.updated > 0) {
    return SCAN_RESULTS.UPDATED;
  }
  return SCAN_RESULTS.NO_UPDATE;
}

async function waitAtMost(promise, ms) {
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => resolve(WAIT_TIMED_OUT), ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
 * @param {{ fetch?: typeof fetch, logger?: object }} [options]
 */
export function createMonitor(gladys, { fetch, logger = defaultLogger } = {}) {
  let config = normalizeConfig();
  let client = createWatchtowerClient(config, { fetch });

  // What the actions, the widget and the tests read (see snapshot()).
  const status = {
    configured: false,
    online: null, // null until the first reading
    error: null, // WATCHTOWER_ERRORS code of the last failed reading
    metrics: null, // last figures read
    updating: false, // an update started by the integration is running
    lastUpdateError: null, // WATCHTOWER_ERRORS code of the last failed update
  };

  // Memory of the events, moved only by the readings that evaluate them: a
  // reading that skips the events (a scene action) leaves them to the next
  // timer reading instead of losing them.
  let seen = { online: null, scansTotal: null };

  let timer = null;
  let generation = 0;
  let inFlight = null;
  let updateTask = null;
  // Updates started by a scene: the scan they cause fires no trigger, or a
  // scene bound to `scan_completed` could loop through the integration.
  let silentUpdates = 0;
  let lastConnection = null;
  let lastSignature = null;
  const listeners = new Set();

  function snapshot() {
    return { ...status, metrics: status.metrics && { ...status.metrics } };
  }

  // Tell the listeners (the widget nudge) when what they show changed.
  function notifyIfChanged() {
    const signature = JSON.stringify(status);
    if (signature === lastSignature) {
      return;
    }
    lastSignature = signature;
    for (const listener of listeners) {
      try {
        listener(snapshot());
      } catch (err) {
        logger.error('Monitor listener failed', err);
      }
    }
  }

  async function reportConnection(connected, err) {
    const key = connected ? 'connected' : (err?.code ?? WATCHTOWER_ERRORS.HTTP_ERROR);
    if (key === lastConnection) {
      return;
    }
    try {
      if (connected) {
        await gladys.setConnectionStatus(true);
      } else {
        await gladys.setConnectionStatus(false, errorMessage(err));
      }
      lastConnection = key;
    } catch (publishErr) {
      logger.warn(`Cannot report the connection status: ${publishErr.message}`);
    }
  }

  async function fire(key, data) {
    try {
      await gladys.publishSceneEvent(key, data);
      logger.info(`Scene event ${key} fired`);
    } catch (err) {
      logger.error(`Cannot fire the scene event ${key}`, err);
    }
  }

  async function evaluateAvailability(online) {
    const previous = seen.online;
    seen.online = online;
    // The first reading only sets the reference: a restart is no transition.
    if (previous === null || previous === online) {
      return;
    }
    await fire(AVAILABILITY_CHANGED_TRIGGER, {
      status: online ? AVAILABILITY.ONLINE : AVAILABILITY.OFFLINE,
      error: online ? null : status.error,
    });
  }

  async function evaluateScans(metrics) {
    const previous = seen.scansTotal;
    seen.scansTotal = metrics.scansTotal;
    // First reading, no new scan, or Watchtower restarted (its counters
    // restart from zero): nothing to report.
    if (previous === null || metrics.scansTotal <= previous) {
      return;
    }
    if (silentUpdates > 0) {
      logger.debug('Scan caused by a scene action: no scene event');
      return;
    }
    await fire(SCAN_COMPLETED_TRIGGER, {
      result: scanResult(metrics),
      scanned: metrics.scanned,
      updated: metrics.updated,
      failed: metrics.failed,
    });
  }

  async function read({ events }) {
    status.configured = isConfigured(config);
    let metrics;
    try {
      metrics = await client.getMetrics();
    } catch (err) {
      const code = err?.code ?? WATCHTOWER_ERRORS.HTTP_ERROR;
      if (code !== WATCHTOWER_ERRORS.NOT_CONFIGURED) {
        logger.warn(`Cannot read Watchtower: ${err.message}`);
      }
      status.online = false;
      status.error = code;
      await reportConnection(false, err);
      // An unconfigured integration is not "Watchtower went offline".
      if (events && code !== WATCHTOWER_ERRORS.NOT_CONFIGURED) {
        await evaluateAvailability(false);
      }
      notifyIfChanged();
      return snapshot();
    }
    status.online = true;
    status.error = null;
    status.metrics = metrics;
    try {
      await gladys.publishChangedStates(watchtowerDevice.buildStates(gladys, metrics), {
        heartbeat: STATE_HEARTBEAT_MS,
      });
    } catch (err) {
      logger.warn(`Cannot publish the Watchtower states: ${err.message}`);
    }
    await reportConnection(true);
    if (events) {
      await evaluateAvailability(true);
      await evaluateScans(metrics);
    }
    notifyIfChanged();
    return snapshot();
  }

  /**
   * Read Watchtower now. Concurrent calls share the reading in flight, unless
   * `fresh` asks for a reading started after this call.
   * @param {{ events?: boolean, fresh?: boolean }} [options] `events: false`
   *   leaves the scene triggers to the next timer reading
   */
  async function refresh({ events = true, fresh = false } = {}) {
    if (inFlight && fresh) {
      await inFlight.catch(() => {});
    }
    if (!inFlight) {
      inFlight = read({ events }).finally(() => {
        inFlight = null;
      });
    }
    return inFlight;
  }

  function schedule(currentGeneration) {
    timer = setTimeout(async () => {
      timer = null;
      try {
        await refresh();
      } catch (err) {
        logger.error('Watchtower reading failed', err);
      }
      if (currentGeneration === generation) {
        schedule(currentGeneration);
      }
    }, config.poll_frequency * 1000);
    timer.unref?.();
  }

  function stop() {
    generation += 1;
    clearTimeout(timer);
    timer = null;
  }

  return {
    refresh,
    snapshot,

    /** Apply a (normalized) configuration; takes effect at the next reading. */
    setConfig(newConfig) {
      if (newConfig.url !== config.url) {
        // Another Watchtower: its counters are not comparable with the old ones.
        seen = { online: null, scansTotal: null };
        status.metrics = null;
      }
      config = newConfig;
      client = createWatchtowerClient(config, { fetch });
      status.configured = isConfigured(config);
    },

    /** Read now, then every `poll_frequency` seconds until stop(). */
    async start() {
      stop();
      const currentGeneration = generation;
      // Gladys may have lost the status while the integration was away.
      lastConnection = null;
      // Never reuse a reading started with the previous configuration.
      await refresh({ fresh: true });
      if (currentGeneration === generation) {
        schedule(currentGeneration);
      }
    },

    stop,

    /** Call `listener(snapshot)` when what the widget shows changed. */
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    /** Resolves once the update started by the integration (if any) is over. */
    async whenUpdateDone() {
      await updateTask;
    },

    /**
     * Ask Watchtower to update now, and wait at most `waitMs` for it.
     * Resolves `{ started, completed, metrics }`: `started: false` when an
     * update started by the integration is already running, `completed: false`
     * when Watchtower is still busy past `waitMs` (the update goes on, its
     * results arrive with the next readings). Throws when Watchtower refused.
     * @param {{ images?: string[], waitMs: number, silent?: boolean }} options
     *   `silent`: started by a scene, its scan fires no `scan_completed`
     */
    async runUpdate({ images = [], waitMs, silent = false }) {
      if (!isConfigured(config)) {
        throw new WatchtowerError(
          WATCHTOWER_ERRORS.NOT_CONFIGURED,
          'Enter the Watchtower address and API token.',
        );
      }
      if (updateTask) {
        return { started: false, completed: false, metrics: null };
      }
      logger.info(
        images.length > 0
          ? `Update requested for ${images.length} image(s)`
          : 'Update requested for every container',
      );
      status.updating = true;
      status.lastUpdateError = null;
      notifyIfChanged();
      if (silent) {
        silentUpdates += 1;
      }
      const currentClient = client;
      updateTask = (async () => {
        let error = null;
        try {
          await currentClient.update(images);
        } catch (err) {
          error = err;
          logger.warn(`Watchtower update failed: ${err.message}`);
        }
        try {
          status.updating = false;
          status.lastUpdateError = error ? (error.code ?? WATCHTOWER_ERRORS.HTTP_ERROR) : null;
          // A reading started AFTER the update, so it sees the new scan.
          const after = await refresh({ fresh: true });
          return { error, metrics: after.online ? after.metrics : null };
        } finally {
          if (silent) {
            silentUpdates -= 1;
          }
          updateTask = null;
          notifyIfChanged();
        }
      })().catch((err) => ({ error: err, metrics: null }));

      const outcome = await waitAtMost(updateTask, waitMs);
      if (outcome === WAIT_TIMED_OUT) {
        return { started: true, completed: false, metrics: null };
      }
      if (outcome.error) {
        throw outcome.error;
      }
      return { started: true, completed: true, metrics: outcome.metrics };
    },
  };
}
