import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEV_STATUS,
  IAlarmClient,
  buildRequest,
  decodeFrame,
  decodeValue,
  encodeFrame,
  parseResponse,
  statusName,
  xor,
} from '../src/ialarm.js';
import { startFakePanel } from '../test-support/fakePanel.js';

test('xor is its own inverse and follows the protocol key table', () => {
  const clear = Buffer.from('<Root/>');
  assert.deepEqual(xor(xor(clear)), clear);
  // First key bytes are 0x0c, 0x38: 0x3c ('<') ^ 0x0c = 0x30.
  assert.equal(xor(clear)[0], 0x30);
});

test('a frame carries the header, the scrambled body and the sequence trailer', () => {
  const xml = buildRequest('GetAlarmStatus', [['DevStatus'], ['Err']]);
  assert.equal(
    xml,
    '<Root><Host><GetAlarmStatus><DevStatus></DevStatus><Err></Err></GetAlarmStatus></Host></Root>',
  );
  const frame = encodeFrame(xml, 1);
  assert.equal(
    frame.subarray(0, 16).toString(),
    `@ieM${String(xml.length).padStart(4, '0')}00010000`,
  );
  assert.equal(frame.subarray(-4).toString(), '0001');
  assert.equal(decodeFrame(frame), xml);
});

test('typed values are decoded', () => {
  assert.equal(decodeValue('ERR|00'), 0);
  assert.equal(decodeValue('TYP,ARM|2'), 2);
  assert.equal(decodeValue('S32,0,0|12'), 12);
  assert.equal(decodeValue('STR,5|hello'), 'hello');
  assert.equal(decodeValue('MAC,17|00:11:22:aa:bb:cc'), '00:11:22:AA:BB:CC');
  assert.equal(decodeValue('plain'), 'plain');
  assert.deepEqual(parseResponse('<A><B>TYP,X|1</B><C>S32,0,0|7</C></A>'), { B: 1, C: 7 });
});

test('statusName maps the raw status, and an alarming zone on an armed panel is triggered', () => {
  assert.equal(statusName(DEV_STATUS.ARMED_AWAY), 'armed_away');
  assert.equal(statusName(DEV_STATUS.ARMED_STAY), 'armed_home');
  assert.equal(statusName(DEV_STATUS.DISARMED), 'disarmed');
  assert.equal(statusName(DEV_STATUS.CANCEL), 'disarmed');
  assert.equal(statusName(DEV_STATUS.TRIGGERED), 'triggered');
  assert.equal(statusName(DEV_STATUS.ARMED_AWAY, true), 'triggered');
  assert.equal(statusName(DEV_STATUS.DISARMED, true), 'disarmed');
});

test('the client reads the MAC, the status and the paginated zones from a panel', async () => {
  const panel = await startFakePanel({ devStatus: 2, zones: [1, 3, 1, 1, 2] });
  try {
    const client = new IAlarmClient(panel.config);
    assert.equal(await client.getMac(), '00:11:22:AA:BB:CC');
    assert.deepEqual(await client.getZones(), [1, 3, 1, 1, 2]);
    const result = await client.getStatus();
    assert.equal(result.status, 'triggered', 'armed (home) + a zone in alarm');
    assert.equal(result.devStatus, DEV_STATUS.ARMED_STAY);
  } finally {
    await panel.close();
  }
});

test('the client sends the arm, disarm and cancel commands', async () => {
  const panel = await startFakePanel();
  try {
    const client = new IAlarmClient(panel.config);
    await client.armAway();
    assert.equal(panel.state.devStatus, 0);
    await client.armHome();
    assert.equal(panel.state.devStatus, 2);
    await client.cancelAlarm();
    assert.equal(panel.state.devStatus, 3);
    await client.disarm();
    assert.equal(panel.state.devStatus, 1);
    assert.ok(panel.state.requests.some((xml) => xml.includes('TYP,STAY|2')));
  } finally {
    await panel.close();
  }
});

test('an unreachable panel is an error, not a hang', async () => {
  const panel = await startFakePanel();
  const { config } = panel;
  await panel.close();
  await assert.rejects(
    new IAlarmClient({ ...config, timeoutMs: 1000 }).getMac(),
    /unreachable|closed/,
  );
});

test('the client needs a host', () => {
  assert.throws(() => new IAlarmClient({}), /host/);
});
