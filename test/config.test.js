import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig, DEFAULT_CONFIG } from '../src/config.js';

test('normalizeConfig returns the defaults when called with no argument', () => {
  assert.deepEqual(normalizeConfig(), DEFAULT_CONFIG);
});

test('normalizeConfig keeps user values and coerces form strings', () => {
  const config = normalizeConfig({ host: ' 192.168.1.50 ', port: '18035', poll_interval: '60' });
  assert.equal(config.host, '192.168.1.50');
  assert.equal(config.port, 18035);
  assert.equal(config.poll_interval, 60);
});

test('normalizeConfig falls back on invalid ports and caps too short intervals', () => {
  assert.equal(normalizeConfig({ port: 'abc' }).port, 18034);
  assert.equal(normalizeConfig({ port: 70000 }).port, 18034);
  assert.equal(normalizeConfig({ poll_interval: 1 }).poll_interval, 10);
});
