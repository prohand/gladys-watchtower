import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers/setup.js';

test('run_update returns the figures of the update', async (t) => {
  const { gladys, watchtower, cleanup } = await setup();
  t.after(cleanup);
  watchtower.state.nextScan = { scanned: 7, updated: 2, failed: 1 };
  const ack = await gladys.fake.sceneAction('run_update', { images: 'nginx' });
  assert.equal(ack.success, true);
  assert.deepEqual(ack.data.outputs, { completed: true, scanned: 7, updated: 2, failed: 1 });
  const update = watchtower.state.requests.find((request) => request.path === '/v1/update');
  assert.deepEqual(update.query, { image: 'nginx' });
});

test('the scan a scene caused fires no scan_completed, now or later', async (t) => {
  // A scene "on scan_completed → run_update" must not loop.
  const { gladys, monitor, cleanup } = await setup();
  t.after(cleanup);
  await gladys.fake.sceneAction('run_update', {});
  await monitor.refresh();
  assert.deepEqual(gladys.fake.sceneEvents, []);
});

test('run_update answers completed: false when Watchtower is still busy', async (t) => {
  const { gladys, watchtower, monitor, cleanup } = await setup();
  t.after(cleanup);
  watchtower.state.holdUpdates = true;
  const result = await monitor.runUpdate({ waitMs: 5, silent: true });
  assert.deepEqual(result, { started: true, completed: false, metrics: null });
  assert.equal(monitor.snapshot().updating, true);
  // A second request while it runs is not sent to Watchtower.
  assert.equal((await monitor.runUpdate({ waitMs: 5 })).started, false);
  assert.equal(watchtower.heldUpdates, 1);

  watchtower.release();
  await monitor.whenUpdateDone();
  assert.equal(monitor.snapshot().updating, false);
  assert.equal(monitor.snapshot().metrics.scansTotal, 4);
  assert.deepEqual(gladys.fake.sceneEvents, []);
});

test('run_update fails the scene action when Watchtower refuses it', async (t) => {
  const { gladys, watchtower, cleanup } = await setup();
  t.after(cleanup);
  watchtower.state.updateEnabled = false;
  const ack = await gladys.fake.sceneAction('run_update', {});
  assert.equal(ack.success, false);
  assert.match(ack.error, /\/v1\/update/);
});

test('refresh_status returns the current figures', async (t) => {
  const { gladys, cleanup } = await setup();
  t.after(cleanup);
  const ack = await gladys.fake.sceneAction('refresh_status');
  assert.deepEqual(ack.data.outputs, {
    online: true,
    scanned: 5,
    updated: 0,
    failed: 0,
    scans_total: 3,
  });
});

test('refresh_status leaves the triggers to the next timer reading', async (t) => {
  const { gladys, watchtower, monitor, cleanup } = await setup();
  t.after(cleanup);
  watchtower.scan();
  await gladys.fake.sceneAction('refresh_status');
  assert.deepEqual(gladys.fake.sceneEvents, []);
  await monitor.refresh();
  assert.deepEqual(
    gladys.fake.sceneEvents.map((event) => event.key),
    ['scan_completed'],
  );
});

test('refresh_status says when Watchtower is offline', async (t) => {
  const { gladys, watchtower, cleanup } = await setup();
  t.after(cleanup);
  watchtower.state.down = true;
  const ack = await gladys.fake.sceneAction('refresh_status');
  assert.deepEqual(ack.data.outputs, { online: false });
});
