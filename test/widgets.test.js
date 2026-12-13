import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { ALARM_STATUS_WIDGET, WIDGETS, refreshWidgets } from '../src/widgets.js';
import { refresh, resetRuntime, runtime } from '../src/devices/alarmPanel.js';
import { normalizeConfig } from '../src/config.js';
import { startFakePanel } from '../test-support/fakePanel.js';

const widget = WIDGETS[ALARM_STATUS_WIDGET];
const getContent = () => widget.get(createFakeGladys(), { settings: {}, language: 'en' });
const statusItem = (content) => content.components.find((c) => c.type === 'status').items[0];

beforeEach(() => resetRuntime());

test('the content is valid for every status', async () => {
  for (const [status, reachable] of [
    [null, null],
    ['disarmed', true],
    ['armed_away', true],
    ['armed_home', true],
    ['triggered', true],
    ['armed_away', false],
  ]) {
    runtime.status = status;
    runtime.reachable = reachable;
    assert.deepEqual(validateWidgetContent(await getContent()), [], `${status}/${reachable}`);
  }
});

test('the status row follows the panel, in danger when the alarm rings', async () => {
  runtime.status = 'triggered';
  runtime.reachable = true;
  assert.equal(statusItem(await getContent()).color, 'danger');
  runtime.status = 'disarmed';
  assert.equal(statusItem(await getContent()).color, 'success');
});

test('every button runs its command on the panel and answers a short toast', async () => {
  const panel = await startFakePanel({ devStatus: 1 });
  try {
    const gladys = createFakeGladys();
    const config = normalizeConfig(panel.config);
    const buttons = (await getContent()).components.filter((c) => c.type === 'button');
    assert.equal(buttons.length, 4);
    for (const { action } of buttons) {
      const toast = await widget.action(gladys, { actionKey: action.key, params: {}, config });
      assert.ok(toast.en && toast.en.length <= 200);
    }
    assert.equal(panel.state.devStatus, 3, 'the last button cancels the alarm');
    await refresh(gladys, config);
    assert.equal(runtime.status, 'disarmed');
  } finally {
    await panel.close();
  }
});

test('an unknown widget action fails, so the user sees the error', async () => {
  await assert.rejects(
    widget.action(createFakeGladys(), { actionKey: 'unknown', params: {}, config: {} }),
    /Unknown widget action/,
  );
});

test('refreshWidgets nudges every widget', () => {
  const fresh = createFakeGladys();
  refreshWidgets(fresh);
  assert.deepEqual(fresh.fake.widgetRefreshes, Object.keys(WIDGETS));
});
