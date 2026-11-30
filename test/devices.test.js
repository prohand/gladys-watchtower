import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEVICE_FEATURE_CATEGORIES, DEVICE_FEATURE_TYPES } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { buildDiscoveredDevices, DEVICE_BLUEPRINTS } from '../src/devices/index.js';
import { FEATURES, watchtowerDevice } from '../src/devices/watchtower.js';

const KNOWN_CATEGORIES = new Set(Object.values(DEVICE_FEATURE_CATEGORIES));
const KNOWN_TYPES = new Set(
  Object.values(DEVICE_FEATURE_TYPES).flatMap((group) => Object.values(group)),
);

test('the fake Gladys accepts the discovered devices', async () => {
  const gladys = createFakeGladys();
  await gladys.publishDiscoveredDevices(buildDiscoveredDevices(gladys));
  assert.equal(gladys.fake.discoveredDevices.length, DEVICE_BLUEPRINTS.length);
});

test('every feature carries the NOT NULL columns and SDK constants', () => {
  const gladys = createFakeGladys();
  for (const device of buildDiscoveredDevices(gladys)) {
    for (const feature of device.features) {
      assert.ok(feature.name, `${feature.external_id}: name`);
      assert.equal(typeof feature.read_only, 'boolean');
      assert.equal(typeof feature.has_feedback, 'boolean');
      assert.ok(Number.isFinite(feature.min) && Number.isFinite(feature.max));
      assert.ok(feature.min <= feature.max);
      assert.ok(KNOWN_CATEGORIES.has(feature.category), feature.category);
      assert.ok(KNOWN_TYPES.has(feature.type), feature.type);
    }
  }
});

test('external ids are stable and built from the integration selector', () => {
  const gladys = createFakeGladys(); // selector: test-integration
  const device = watchtowerDevice.buildDevice(gladys);
  // Keys are forever: this test fails if one is renamed by mistake.
  assert.equal(device.external_id, 'ext:test-integration:watchtower:instance');
  assert.deepEqual(
    device.features.map((feature) => feature.external_id),
    Object.values(FEATURES).map((key) => `ext:test-integration:watchtower:instance:${key}`),
  );
});

test('the device is read on the integration timer, never polled by Gladys', () => {
  const device = watchtowerDevice.buildDevice(createFakeGladys());
  assert.equal(device.should_poll, false);
  assert.equal(device.poll_frequency, undefined);
});

test('buildStates maps every metric to its feature', async () => {
  const gladys = createFakeGladys();
  const states = watchtowerDevice.buildStates(gladys, {
    scanned: 9,
    updated: 2,
    failed: 1,
    scansTotal: 40,
    scansSkipped: 3,
  });
  await gladys.publishStates(states);
  assert.equal(
    gladys.fake.lastState(watchtowerDevice.featureExternalId(gladys, FEATURES.SCANNED)),
    9,
  );
  assert.equal(
    gladys.fake.lastState(watchtowerDevice.featureExternalId(gladys, FEATURES.UPDATED)),
    2,
  );
  assert.equal(
    gladys.fake.lastState(watchtowerDevice.featureExternalId(gladys, FEATURES.FAILED)),
    1,
  );
  assert.equal(
    gladys.fake.lastState(watchtowerDevice.featureExternalId(gladys, FEATURES.SCANS_TOTAL)),
    40,
  );
  assert.equal(
    gladys.fake.lastState(watchtowerDevice.featureExternalId(gladys, FEATURES.SCANS_SKIPPED)),
    3,
  );
});
