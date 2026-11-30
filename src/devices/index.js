// -----------------------------------------------------------------------------
// Device registry.
//
// Each device type lives in its own file and exposes:
//   - key                         : short identifier (used in logs)
//   - deviceExternalId(gladys)    : the device external_id
//   - buildDevice(gladys)         : the discovery payload sent to Gladys. Every
//     feature carries `name`, `min`, `max`, `read_only` and `has_feedback`
//   - sceneTriggers               : keys of the manifest `scene_triggers` fired
//     about the device with `gladys.publishSceneEvent`
// -----------------------------------------------------------------------------

import { watchtowerDevice } from './watchtower.js';

export const DEVICE_BLUEPRINTS = [watchtowerDevice];

// Every scene trigger key the integration fires: each one must be declared in
// the manifest `scene_triggers` field, or the core answers 404 (see the tests).
export const SCENE_TRIGGER_KEYS = DEVICE_BLUEPRINTS.flatMap((bp) => bp.sceneTriggers ?? []);

/** Build the discovery payload for Gladys (all devices). */
export function buildDiscoveredDevices(gladys) {
  return DEVICE_BLUEPRINTS.map((bp) => bp.buildDevice(gladys));
}
