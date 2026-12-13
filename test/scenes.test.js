import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { SCENE_ACTIONS } from '../src/scenes.js';
import {
  ALARM_TRIGGERED_TRIGGER,
  PANEL_UNREACHABLE_TRIGGER,
  STATUS_CHANGED_TRIGGER,
  refresh,
  resetRuntime,
} from '../src/devices/alarmPanel.js';
import { normalizeConfig } from '../src/config.js';
import { startFakePanel } from '../test-support/fakePanel.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const keysOf = (list) => (list ?? []).map((entry) => entry.key);

beforeEach(() => resetRuntime());

test('every scene action runs against the panel and returns declared outputs', async () => {
  const panel = await startFakePanel({ devStatus: 1 });
  try {
    const gladys = createFakeGladys();
    const config = normalizeConfig(panel.config);
    const expected = {
      arm_away: ['armed_away', 0],
      arm_home: ['armed_home', 2],
      disarm: ['disarmed', 1],
      cancel_alarm: ['disarmed', 3],
    };
    for (const [key, [status, devStatus]] of Object.entries(expected)) {
      const outputs = await SCENE_ACTIONS[key](gladys, { fields: {}, config });
      assert.deepEqual(outputs, { status });
      assert.equal(panel.state.devStatus, devStatus);
    }
    assert.deepEqual(await SCENE_ACTIONS.refresh_status(gladys, { fields: {}, config }), {
      status: 'disarmed',
    });
    for (const action of manifest.scene_actions) {
      const declared = keysOf(action.outputs);
      assert.ok(declared.includes('status'), `${action.key} declares its output`);
    }
  } finally {
    await panel.close();
  }
});

test('a scene action fails when the panel cannot be reached', async () => {
  const panel = await startFakePanel();
  const config = normalizeConfig(panel.config);
  await panel.close();
  await assert.rejects(SCENE_ACTIONS.arm_away(createFakeGladys(), { fields: {}, config }));
});

test('the event data only carries keys the triggers declare, as primitives', async () => {
  const panel = await startFakePanel({ devStatus: 1 });
  try {
    const gladys = createFakeGladys();
    const config = normalizeConfig(panel.config);
    await refresh(gladys, config);
    panel.state.devStatus = 0;
    panel.state.zones = [3];
    await refresh(gladys, config);
    await panel.close();
    for (let i = 0; i < 3; i += 1) await refresh(gladys, config).catch(() => {});

    const keys = new Set(gladys.fake.sceneEvents.map((e) => e.key));
    for (const key of [
      STATUS_CHANGED_TRIGGER,
      ALARM_TRIGGERED_TRIGGER,
      PANEL_UNREACHABLE_TRIGGER,
    ]) {
      assert.ok(keys.has(key), `${key} was fired`);
    }
    for (const { key, data } of gladys.fake.sceneEvents) {
      const trigger = manifest.scene_triggers.find((t) => t.key === key);
      const declared = [...keysOf(trigger.fields), ...keysOf(trigger.variables)];
      for (const [name, value] of Object.entries(data)) {
        assert.ok(declared.includes(name), `${key}: data.${name} would be dropped`);
        assert.notEqual(typeof value, 'object');
      }
      const filter = trigger.fields.find((f) => f.key === 'status');
      if (filter) {
        assert.ok(filter.options.some((o) => o.value === data.status));
      }
    }
  } finally {
    await panel.close().catch(() => {});
  }
});
