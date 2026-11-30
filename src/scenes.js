// -----------------------------------------------------------------------------
// Scene actions (manifest `scene_actions`), registered by src/app.js with
// `gladys.onSceneAction(key, ...)`.
//
// The rules that matter:
//   - `fields` arrive RESOLVED (scene variables substituted, defaults applied);
//   - resolve the declared `outputs` (scalars only); a declared output left
//     out is null for the following actions of the scene;
//   - throwing fails THIS action only: the scene logs it and continues;
//   - never fire a scene event as a consequence of a received action, or a
//     scene bound to that event loops through the integration: the update
//     runs `silent`, and the refresh leaves the triggers to the next timer
//     reading (src/monitor.js).
//
// The scene triggers (`scan_completed`, `availability_changed`) are fired by
// src/monitor.js, which sees the events happen.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { parseImages } from './watchtower.js';

const logger = createLogger({ name: 'scenes' });

// The manifest gives `run_update` 120 s (`timeout_seconds`), counted from
// the moment the scene reaches it: answer before, with `completed: false`
// when Watchtower is still pulling images.
export const SCENE_UPDATE_WAIT_MS = 100_000;

function figures(metrics) {
  return metrics
    ? { scanned: metrics.scanned, updated: metrics.updated, failed: metrics.failed }
    : {};
}

export const SCENE_ACTIONS = {
  async run_update(monitor, fields) {
    const images = parseImages(fields?.images);
    logger.info('Scene action run_update');
    const result = await monitor.runUpdate({
      images,
      waitMs: SCENE_UPDATE_WAIT_MS,
      silent: true,
    });
    return { completed: result.completed, ...figures(result.metrics) };
  },

  async refresh_status(monitor) {
    logger.info('Scene action refresh_status');
    const snapshot = await monitor.refresh({ events: false });
    if (!snapshot.online) {
      return { online: false };
    }
    return {
      online: true,
      ...figures(snapshot.metrics),
      scans_total: snapshot.metrics.scansTotal,
    };
  },
};
