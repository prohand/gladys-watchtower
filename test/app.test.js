import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FEATURES, watchtowerDevice } from '../src/devices/watchtower.js';
import { STATUS_WIDGET } from '../src/widgets.js';
import { CONFIG, setup } from './helpers/setup.js';

test('on connection: device published, Watchtower read, states and status reported', async (t) => {
  const { gladys, cleanup } = await setup();
  t.after(cleanup);
  assert.equal(gladys.fake.discoveredDevices.length, 1);
  assert.equal(
    gladys.fake.lastState(watchtowerDevice.featureExternalId(gladys, FEATURES.SCANNED)),
    5,
  );
  assert.equal(
    gladys.fake.lastState(watchtowerDevice.featureExternalId(gladys, FEATURES.SCANS_TOTAL)),
    3,
  );
  assert.deepEqual(gladys.fake.connectionStatus, { connected: true });
  // The first reading is a reference, not an event.
  assert.deepEqual(gladys.fake.sceneEvents, []);
});

test('a scan request re-publishes the device', async (t) => {
  const { gladys, cleanup } = await setup();
  t.after(cleanup);
  await gladys.fake.scanRequest();
  assert.equal(gladys.fake.discoveredDevices[0].name, 'Watchtower');
});

test('a scheduled scan fires scan_completed with its figures', async (t) => {
  const { gladys, watchtower, monitor, cleanup } = await setup();
  t.after(cleanup);
  watchtower.state.nextScan = { scanned: 8, updated: 2, failed: 0 };
  watchtower.scan();
  await monitor.refresh();
  assert.deepEqual(gladys.fake.sceneEvents, [
    { key: 'scan_completed', data: { result: 'updated', scanned: 8, updated: 2, failed: 0 } },
  ]);
  assert.equal(
    gladys.fake.lastState(watchtowerDevice.featureExternalId(gladys, FEATURES.UPDATED)),
    2,
  );
  // Nothing new: no second event.
  await monitor.refresh();
  assert.equal(gladys.fake.sceneEvents.length, 1);
});

test('the scan result tells failures and quiet scans apart', async (t) => {
  const { gladys, watchtower, monitor, cleanup } = await setup();
  t.after(cleanup);
  watchtower.state.nextScan = { scanned: 8, updated: 1, failed: 1 };
  watchtower.scan();
  await monitor.refresh();
  watchtower.state.nextScan = { scanned: 8, updated: 0, failed: 0 };
  watchtower.scan();
  await monitor.refresh();
  assert.deepEqual(
    gladys.fake.sceneEvents.map((event) => event.data.result),
    ['failed', 'no_update'],
  );
});

test('a Watchtower restart (counters back to zero) fires nothing', async (t) => {
  const { gladys, watchtower, monitor, cleanup } = await setup({
    metrics: { scanned: 5, updated: 0, failed: 0, scansTotal: 40, scansSkipped: 0 },
  });
  t.after(cleanup);
  watchtower.state.metrics.scansTotal = 1;
  await monitor.refresh();
  assert.deepEqual(gladys.fake.sceneEvents, []);
  // Then the next scan is detected from the new reference.
  watchtower.scan();
  await monitor.refresh();
  assert.equal(gladys.fake.sceneEvents.length, 1);
});

test('availability_changed follows Watchtower going offline and back', async (t) => {
  const { gladys, watchtower, monitor, cleanup } = await setup();
  t.after(cleanup);
  watchtower.state.down = true;
  await monitor.refresh();
  await monitor.refresh(); // still down: no second event
  watchtower.state.down = false;
  await monitor.refresh();
  assert.deepEqual(gladys.fake.sceneEvents, [
    { key: 'availability_changed', data: { status: 'offline', error: 'unreachable' } },
    { key: 'availability_changed', data: { status: 'online', error: null } },
  ]);
  const statuses = gladys.fake.connectionStatuses;
  assert.equal(statuses.at(-2).connected, false);
  for (const lang of ['en', 'fr', 'de', 'es']) {
    assert.ok(statuses.at(-2).message[lang], `offline message in ${lang}`);
  }
  assert.deepEqual(statuses.at(-1), { connected: true });
});

test('a refused token is reported in the Configuration screen', async (t) => {
  const { gladys, watchtower, monitor, cleanup } = await setup();
  t.after(cleanup);
  watchtower.state.token = 'rotated';
  await monitor.refresh();
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.match(gladys.fake.connectionStatus.message.en, /token/);
});

test('without configuration: nothing requested, a status asks to configure', async (t) => {
  const { gladys, watchtower, cleanup } = await setup({ config: {} });
  t.after(cleanup);
  assert.equal(watchtower.state.requests.length, 0);
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.match(gladys.fake.connectionStatus.message.en, /address and API token/);
  assert.deepEqual(gladys.fake.sceneEvents, []);
});

test('saving the configuration reads Watchtower right away', async (t) => {
  const { gladys, watchtower, cleanup } = await setup({ config: {} });
  t.after(cleanup);
  await gladys.fake.configUpdated(CONFIG);
  assert.equal(watchtower.state.requests.length, 1);
  assert.deepEqual(gladys.fake.connectionStatus, { connected: true });
});

test('the timer reads Watchtower every poll_frequency seconds, until disconnected', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { gladys, watchtower, cleanup } = await setup();
  t.after(cleanup);
  const flush = () => new Promise((resolve) => setImmediate(resolve));
  watchtower.scan();
  t.mock.timers.tick(299_000);
  await flush();
  assert.equal(gladys.fake.sceneEvents.length, 0);
  t.mock.timers.tick(1_000);
  await flush();
  assert.equal(gladys.fake.sceneEvents.length, 1);

  await gladys.disconnect();
  const requests = watchtower.state.requests.length;
  t.mock.timers.tick(3_600_000);
  await flush();
  assert.equal(watchtower.state.requests.length, requests);
});

test('the widget is nudged when what it shows changes, not on every reading', async (t) => {
  const { gladys, watchtower, monitor, cleanup } = await setup();
  t.after(cleanup);
  const nudges = () => gladys.fake.widgetRefreshes.filter((key) => key === STATUS_WIDGET).length;
  const before = nudges();
  await monitor.refresh();
  assert.equal(nudges(), before);
  watchtower.scan();
  await monitor.refresh();
  assert.equal(nudges(), before + 1);
});

test('test_connection reports the figures, or why it failed, in four languages', async (t) => {
  const { gladys, watchtower, cleanup } = await setup();
  t.after(cleanup);
  const ok = await gladys.fake.action('test_connection');
  assert.equal(ok.success, true);
  assert.match(ok.data.message.en, /Connected to Watchtower: 5 containers/);
  watchtower.state.metricsEnabled = false;
  const ko = await gladys.fake.action('test_connection');
  for (const lang of ['en', 'fr', 'de', 'es']) {
    assert.match(ko.data.message[lang], /WATCHTOWER_HTTP_API_METRICS/);
  }
});

test('update_now runs the update and reports its figures', async (t) => {
  const { gladys, watchtower, cleanup } = await setup();
  t.after(cleanup);
  watchtower.state.nextScan = { scanned: 6, updated: 3, failed: 0 };
  const ack = await gladys.fake.action('update_now', { images: 'nginx, redis' });
  assert.equal(ack.data.message.en, 'Update done: 3 updated, 0 failed, 6 checked.');
  const update = watchtower.state.requests.find((request) => request.path === '/v1/update');
  assert.deepEqual(update.query, { image: 'nginx,redis' });
  // Started by the user, not by a scene: the scan is reported.
  assert.deepEqual(
    gladys.fake.sceneEvents.map((event) => event.key),
    ['scan_completed'],
  );
});

test('update_now explains a disabled update API', async (t) => {
  const { gladys, watchtower, cleanup } = await setup();
  t.after(cleanup);
  watchtower.state.updateEnabled = false;
  const ack = await gladys.fake.action('update_now', {});
  assert.match(ack.data.message.en, /WATCHTOWER_HTTP_API_UPDATE/);
});
