import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { buildStatusContent, refreshWidgets, STATUS_WIDGET, WIDGETS } from '../src/widgets.js';
import { setup } from './helpers/setup.js';

const LANGUAGES = ['en', 'fr', 'de', 'es'];

const METRICS = { scanned: 9, updated: 2, failed: 1, scansTotal: 40, scansSkipped: 2 };
const SNAPSHOTS = {
  'not configured': { configured: false, online: false, error: 'not_configured', metrics: null },
  connecting: { configured: true, online: null, error: null, metrics: null },
  online: { configured: true, online: true, error: null, metrics: METRICS },
  offline: { configured: true, online: false, error: 'unreachable', metrics: METRICS },
  updating: { configured: true, online: true, metrics: METRICS, updating: true },
  'update failed': {
    configured: true,
    online: true,
    metrics: METRICS,
    lastUpdateError: 'http_error',
  },
};

// Every text of a content, multi-language objects included.
function texts(value) {
  if (Array.isArray(value)) {
    return value.flatMap(texts);
  }
  if (value && typeof value === 'object') {
    if (typeof value.en === 'string') {
      return [value];
    }
    return Object.values(value).flatMap(texts);
  }
  return [];
}

for (const [name, snapshot] of Object.entries(SNAPSHOTS)) {
  test(`the ${name} content is rendered exactly as sent, in four languages`, () => {
    const content = buildStatusContent(snapshot);
    assert.deepEqual(validateWidgetContent(content), []);
    for (const text of texts(content.components)) {
      for (const lang of LANGUAGES) {
        assert.ok(text[lang], `"${text.en}" has no ${lang} text`);
      }
    }
  });
}

test('the online content shows the last scan figures and the update button', () => {
  const content = buildStatusContent(SNAPSHOTS.online);
  const tiles = content.components.filter((component) => component.type === 'value');
  assert.deepEqual(
    tiles.map((tile) => tile.value),
    [9, 2, 1],
  );
  const button = content.components.find((component) => component.type === 'button');
  assert.deepEqual(button.action, { key: 'update', confirm: true });
});

test('without configuration there is no update button', () => {
  const content = buildStatusContent(SNAPSHOTS['not configured']);
  assert.equal(content.components.filter((component) => component.type === 'button').length, 0);
});

test('the widget served through the SDK reflects the live reading', async (t) => {
  const { gladys, cleanup } = await setup();
  t.after(cleanup);
  const ack = await gladys.fake.widgetGet(STATUS_WIDGET, { language: 'fr' });
  assert.equal(ack.success, true);
  const tiles = ack.data.content.components.filter((component) => component.type === 'value');
  assert.equal(tiles[0].value, 5);
});

test('the update button runs an update and answers a short toast', async (t) => {
  const { gladys, watchtower, cleanup } = await setup();
  t.after(cleanup);
  const ack = await gladys.fake.widgetAction(STATUS_WIDGET, 'update', {});
  assert.equal(ack.success, true);
  for (const lang of LANGUAGES) {
    assert.ok(ack.data.message[lang].length <= 200, `${lang} toast too long`);
  }
  assert.ok(watchtower.state.requests.some((request) => request.path === '/v1/update'));
});

test('an unknown widget action fails, so the user sees the error', async (t) => {
  const { gladys, cleanup } = await setup();
  t.after(cleanup);
  const ack = await gladys.fake.widgetAction(STATUS_WIDGET, 'unknown', {});
  assert.equal(ack.success, false);
  assert.match(ack.error, /Unknown widget action/);
});

test('refreshWidgets nudges every widget', () => {
  const gladys = createFakeGladys();
  refreshWidgets(gladys);
  assert.deepEqual(gladys.fake.widgetRefreshes, Object.keys(WIDGETS));
});
