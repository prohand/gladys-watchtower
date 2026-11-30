import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CONFIG, isConfigured, normalizeConfig } from '../src/config.js';

test('normalizeConfig returns the defaults when called with no argument', () => {
  assert.deepEqual(normalizeConfig(), DEFAULT_CONFIG);
});

test('normalizeConfig cleans the address: scheme added, trailing slashes removed', () => {
  assert.equal(normalizeConfig({ url: ' 192.168.1.10:8080/ ' }).url, 'http://192.168.1.10:8080');
  assert.equal(
    normalizeConfig({ url: 'https://host/watchtower//' }).url,
    'https://host/watchtower',
  );
  assert.equal(normalizeConfig({ url: 'HTTP://host:8080' }).url, 'HTTP://host:8080');
});

test('normalizeConfig trims the token', () => {
  assert.equal(normalizeConfig({ api_token: '  abc  ' }).api_token, 'abc');
});

test('normalizeConfig coerces and bounds the refresh interval', () => {
  assert.equal(normalizeConfig({ poll_frequency: '600' }).poll_frequency, 600);
  assert.equal(normalizeConfig({ poll_frequency: 5 }).poll_frequency, 60);
  assert.equal(normalizeConfig({ poll_frequency: 99999 }).poll_frequency, 3600);
  assert.equal(normalizeConfig({ poll_frequency: 'abc' }).poll_frequency, 300);
});

test('isConfigured needs both the address and the token', () => {
  assert.equal(isConfigured(normalizeConfig()), false);
  assert.equal(isConfigured(normalizeConfig({ url: 'http://h:8080' })), false);
  assert.equal(isConfigured(normalizeConfig({ api_token: 't' })), false);
  assert.equal(isConfigured(normalizeConfig({ url: 'http://h:8080', api_token: 't' })), true);
});
