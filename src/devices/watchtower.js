// -----------------------------------------------------------------------------
// Device type: the WATCHTOWER instance.
//
// One device carries the figures Watchtower publishes on /v1/metrics: the
// containers checked, updated and failed at its last scan, and its scan
// counters since it started. They are integer counters, read by
// src/monitor.js on its own timer (the scene triggers and the widget need the
// figures even before the user adds the device, so no Gladys polling).
// -----------------------------------------------------------------------------

import { DEVICE_FEATURE_CATEGORIES, DEVICE_FEATURE_TYPES } from '@gladysassistant/integration-sdk';

const DEVICE_TYPE = 'watchtower';

// Watchtower has no serial nor instance id, and one integration talks to ONE
// Watchtower. Its address is no identity either: it changes with DHCP or a
// move to another host, and changing an external id orphans the device
// history and the scenes using it. Hence a fixed platform id, made unique by
// the integration selector the SDK prefixes every external id with.
const PLATFORM_DEVICE_ID = 'instance';

// Feature keys: part of the external ids, so forever.
export const FEATURES = {
  SCANNED: 'containers-scanned',
  UPDATED: 'containers-updated',
  FAILED: 'containers-failed',
  SCANS_TOTAL: 'scans-total',
  SCANS_SKIPPED: 'scans-skipped',
};

// Which metric feeds which feature, with its label and range.
const FEATURE_DEFINITIONS = [
  { key: FEATURES.SCANNED, metric: 'scanned', name: 'Containers checked (last scan)', max: 10000 },
  { key: FEATURES.UPDATED, metric: 'updated', name: 'Containers updated (last scan)', max: 10000 },
  { key: FEATURES.FAILED, metric: 'failed', name: 'Updates failed (last scan)', max: 10000 },
  { key: FEATURES.SCANS_TOTAL, metric: 'scansTotal', name: 'Scans since start', max: 1000000000 },
  {
    key: FEATURES.SCANS_SKIPPED,
    metric: 'scansSkipped',
    name: 'Scans skipped since start',
    max: 1000000000,
  },
];

// Scene trigger keys, as declared in the manifest `scene_triggers` field. Keys
// are forever: scenes store them.
export const SCAN_COMPLETED_TRIGGER = 'scan_completed';
export const AVAILABILITY_CHANGED_TRIGGER = 'availability_changed';

function ids(gladys) {
  return gladys.externalIds(DEVICE_TYPE, PLATFORM_DEVICE_ID);
}

export const watchtowerDevice = {
  key: DEVICE_TYPE,

  // Scene triggers this device fires, through src/monitor.js (checked against
  // the manifest by the tests).
  sceneTriggers: [SCAN_COMPLETED_TRIGGER, AVAILABILITY_CHANGED_TRIGGER],

  deviceExternalId(gladys) {
    return ids(gladys).device;
  },

  featureExternalId(gladys, featureKey) {
    return ids(gladys).feature(featureKey);
  },

  buildDevice(gladys) {
    const deviceIds = ids(gladys);
    return {
      name: 'Watchtower',
      external_id: deviceIds.device,
      // Read on the integration's own timer (src/monitor.js), at the interval
      // the user chose: Gladys never polls this device.
      should_poll: false,
      features: FEATURE_DEFINITIONS.map((definition) => ({
        name: definition.name,
        external_id: deviceIds.feature(definition.key),
        category: DEVICE_FEATURE_CATEGORIES.COUNTER_SENSOR,
        type: DEVICE_FEATURE_TYPES.SENSOR.INTEGER,
        min: 0,
        max: definition.max,
        read_only: true,
        has_feedback: false,
        keep_history: true,
      })),
    };
  },

  /** The `publishStates` entries of a metrics reading. */
  buildStates(gladys, metrics) {
    const deviceIds = ids(gladys);
    return FEATURE_DEFINITIONS.map((definition) => ({
      device_feature_external_id: deviceIds.feature(definition.key),
      state: metrics[definition.metric],
    }));
  },
};
