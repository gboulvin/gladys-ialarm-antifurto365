import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import {
  ALARM_TRIGGERED_TRIGGER,
  PANEL_UNREACHABLE_TRIGGER,
  STATUS_CHANGED_TRIGGER,
  buildDevice,
  discoverDevices,
  externalIdsFor,
  onSetValue,
  refresh,
  resetRuntime,
  runCommand,
  runtime,
  startMonitor,
} from '../src/devices/alarmPanel.js';
import { normalizeConfig } from '../src/config.js';
import { startFakePanel } from '../test-support/fakePanel.js';

const MAC = '00:11:22:AA:BB:CC';

beforeEach(() => resetRuntime());

const stateOf = (gladys, key) =>
  gladys.fake.states.filter((s) => s.device_feature_external_id.endsWith(`:${key}`)).at(-1);

test('every feature carries the columns Gladys needs to create it', () => {
  const gladys = createFakeGladys();
  const device = buildDevice(gladys, MAC);
  assert.ok(device.external_id.includes('001122aabbcc'), 'built from the MAC, not the IP');
  for (const feature of device.features) {
    for (const column of ['name', 'min', 'max', 'read_only', 'has_feedback']) {
      assert.notEqual(feature[column], undefined, `${feature.external_id}: ${column}`);
    }
    assert.ok(feature.min <= feature.max);
  }
});

test('Gladys accepts the discovery payload', async () => {
  const panel = await startFakePanel();
  try {
    const gladys = createFakeGladys();
    const devices = await discoverDevices(gladys, normalizeConfig(panel.config));
    assert.equal(devices.length, 1);
    await gladys.publishDiscoveredDevices(devices);
    assert.equal(gladys.fake.discoveredDevices.length, 1);
  } finally {
    await panel.close();
  }
});

test('discovery finds nothing, without failing, when unconfigured or unreachable', async () => {
  const gladys = createFakeGladys();
  assert.deepEqual(await discoverDevices(gladys, normalizeConfig()), []);
  const panel = await startFakePanel();
  const config = normalizeConfig(panel.config);
  await panel.close();
  assert.deepEqual(await discoverDevices(gladys, config), []);
});

test('a read publishes the three states, with no event for the first read', async () => {
  const panel = await startFakePanel({ devStatus: 0, zones: [1, 1] });
  try {
    const gladys = createFakeGladys();
    const config = normalizeConfig(panel.config);
    assert.equal(await refresh(gladys, config), 'armed_away');
    assert.equal(stateOf(gladys, 'armed').state, 1);
    assert.equal(stateOf(gladys, 'mode').text, 'armed_away');
    assert.equal(stateOf(gladys, 'triggered').state, 0);
    assert.equal(gladys.fake.sceneEvents.length, 0, 'baseline, not an event');
  } finally {
    await panel.close();
  }
});

test('a status change fires alarm_status_changed once, and a trigger fires alarm_triggered', async () => {
  const panel = await startFakePanel({ devStatus: 1 });
  try {
    const gladys = createFakeGladys();
    const config = normalizeConfig(panel.config);
    await refresh(gladys, config);
    await refresh(gladys, config);
    assert.equal(gladys.fake.sceneEvents.length, 0);

    panel.state.devStatus = 0;
    await refresh(gladys, config);
    await refresh(gladys, config);
    assert.equal(gladys.fake.sceneEvents.length, 1, 'one event per transition');
    assert.equal(gladys.fake.sceneEvents[0].key, STATUS_CHANGED_TRIGGER);
    assert.deepEqual(
      {
        s: gladys.fake.sceneEvents[0].data.status,
        p: gladys.fake.sceneEvents[0].data.previous_status,
      },
      { s: 'armed_away', p: 'disarmed' },
    );

    panel.state.zones = [3, 1];
    await refresh(gladys, config);
    const keys = gladys.fake.sceneEvents.map((e) => e.key);
    assert.deepEqual(keys.slice(1), [STATUS_CHANGED_TRIGGER, ALARM_TRIGGERED_TRIGGER]);
    assert.equal(stateOf(gladys, 'triggered').state, 1);
    assert.equal(stateOf(gladys, 'mode').text, 'armed_away', 'the mode survives the alarm');
  } finally {
    await panel.close();
  }
});

test('three failed reads fire panel_unreachable once', async () => {
  const panel = await startFakePanel();
  const gladys = createFakeGladys();
  const config = normalizeConfig({ ...panel.config });
  await refresh(gladys, config);
  await panel.close();
  for (let i = 0; i < 4; i += 1) {
    await assert.rejects(refresh(gladys, config));
  }
  const events = gladys.fake.sceneEvents.filter((e) => e.key === PANEL_UNREACHABLE_TRIGGER);
  assert.equal(events.length, 1);
  assert.equal(runtime.reachable, false);
  assert.equal(events[0].data.device, externalIdsFor(gladys, MAC).device);
});

test('controlling the features arms, switches mode and disarms the panel', async () => {
  const panel = await startFakePanel({ devStatus: 1 });
  try {
    const gladys = createFakeGladys();
    const config = normalizeConfig(panel.config);
    await refresh(gladys, config);
    const ids = externalIdsFor(gladys, MAC);
    const feature = (key) => ({ external_id: ids.feature(key) });

    await onSetValue(gladys, { feature: feature('armed'), value: 1, config });
    assert.equal(panel.state.devStatus, 0);
    assert.equal(stateOf(gladys, 'armed').state, 1, 'the state read back is published');

    await onSetValue(gladys, { feature: feature('mode'), value: 'armed_home', config });
    assert.equal(panel.state.devStatus, 2);
    assert.equal(stateOf(gladys, 'mode').text, 'armed_home');

    await onSetValue(gladys, { feature: feature('armed'), value: 0, config });
    assert.equal(panel.state.devStatus, 1);
    assert.equal(stateOf(gladys, 'armed').state, 0);

    await assert.rejects(onSetValue(gladys, { feature: feature('mode'), value: 'x', config }));
    await assert.rejects(onSetValue(gladys, { feature: feature('triggered'), value: 1, config }));
    await assert.rejects(runCommand(gladys, config, 'explode'), /Unknown command/);
  } finally {
    await panel.close();
  }
});

test('the monitor reads at start and then at every poll interval, until stopped', async (t) => {
  const panel = await startFakePanel({ devStatus: 1 });
  try {
    t.mock.timers.enable({ apis: ['setInterval'] });
    const gladys = createFakeGladys();
    const stop = startMonitor(gladys, normalizeConfig(panel.config));
    await new Promise((resolve) => setImmediate(resolve));
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(runtime.status, 'disarmed');
    panel.state.devStatus = 0;
    t.mock.timers.tick(30_000);
    await new Promise((resolve) => setTimeout(resolve, 200));
    assert.equal(runtime.status, 'armed_away');
    stop();
    panel.state.devStatus = 1;
    t.mock.timers.tick(60_000);
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(runtime.status, 'armed_away', 'stopped monitor no longer reads');
  } finally {
    await panel.close();
  }
});

test('an unconfigured monitor does nothing', () => {
  const stop = startMonitor(createFakeGladys(), normalizeConfig());
  assert.equal(typeof stop, 'function');
  stop();
});
