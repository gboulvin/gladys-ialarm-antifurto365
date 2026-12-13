// -----------------------------------------------------------------------------
// Device type: ALARM PANEL (one iAlarm / Antifurto365 control panel).
//
// The panel is read locally by a monitor loop (see startMonitor): every
// `poll_interval` seconds it publishes the states and fires the scene triggers
// on a CHANGE. Commands (arm, disarm...) go through `runCommand`, shared by the
// Gladys feature controls, the scene actions, the widget and the manifest
// action.
//
// The external id is built from the MAC address of the panel (its unique,
// stable platform id), never from the IP address or a label.
// -----------------------------------------------------------------------------

import {
  createLogger,
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
} from '@gladysassistant/integration-sdk';
import { IAlarmClient } from '../ialarm.js';

const DEVICE_TYPE = 'alarm-panel';
const logger = createLogger({ name: DEVICE_TYPE });

// Feature keys are forever (Gladys keys the history and the scenes on them).
export const FEATURE = { ARMED: 'armed', MODE: 'mode', TRIGGERED: 'triggered' };

// Scene trigger keys, as declared in the manifest `scene_triggers`.
export const STATUS_CHANGED_TRIGGER = 'alarm_status_changed';
export const ALARM_TRIGGERED_TRIGGER = 'alarm_triggered';
export const PANEL_UNREACHABLE_TRIGGER = 'panel_unreachable';

// Every trigger key the code fires (each must be declared in the manifest).
export const SCENE_TRIGGER_KEYS = [
  STATUS_CHANGED_TRIGGER,
  ALARM_TRIGGERED_TRIGGER,
  PANEL_UNREACHABLE_TRIGGER,
];

// Dashboard widget to nudge when the state changes (manifest `widgets`).
const WIDGET_KEY = 'alarm_status';

// Statuses, as stored in the `mode` feature and in the trigger data.
export const STATUSES = ['disarmed', 'armed_away', 'armed_home', 'triggered'];

// Commands, by the name used by the scene actions and the widget buttons.
export const COMMANDS = {
  arm_away: (client) => client.armAway(),
  arm_home: (client) => client.armHome(),
  disarm: (client) => client.disarm(),
  cancel_alarm: (client) => client.cancelAlarm(),
};

// Consecutive failed reads before the panel is declared unreachable.
const FAILURES_BEFORE_UNREACHABLE = 3;

// Runtime state, shared with the widget.
export const runtime = {
  mac: null,
  host: null,
  status: null, // last known status name, null = unknown
  lastMode: null, // last arming mode seen (kept while the alarm rings)
  reachable: null, // null = not read yet
  lastChange: null, // Date of the last status change
  failures: 0,
};

/** Reset the runtime state (config change, tests). */
export function resetRuntime() {
  Object.assign(runtime, {
    mac: null,
    host: null,
    status: null,
    lastMode: null,
    reachable: null,
    lastChange: null,
    failures: 0,
  });
}

export function createClient(config) {
  return new IAlarmClient({ host: config.host, port: config.port });
}

// The MAC is read once per host: it identifies the panel.
export async function ensureMac(client, config) {
  if (runtime.mac && runtime.host === config.host) return runtime.mac;
  const mac = await client.getMac();
  runtime.mac = mac;
  runtime.host = config.host;
  return mac;
}

const platformId = (mac) => mac.replace(/[^0-9A-Za-z]/g, '').toLowerCase();

export function externalIdsFor(gladys, mac) {
  return gladys.externalIds(DEVICE_TYPE, platformId(mac));
}

/** Discovery payload of the panel with the given MAC. */
export function buildDevice(gladys, mac) {
  const ids = externalIdsFor(gladys, mac);
  return {
    name: 'iAlarm',
    external_id: ids.device,
    features: [
      {
        name: 'Armed',
        external_id: ids.feature(FEATURE.ARMED),
        category: DEVICE_FEATURE_CATEGORIES.SWITCH,
        type: DEVICE_FEATURE_TYPES.SWITCH.BINARY,
        min: 0,
        max: 1,
        read_only: false, // 1 arms (away), 0 disarms
        has_feedback: true,
        keep_history: true,
      },
      {
        name: 'Mode',
        external_id: ids.feature(FEATURE.MODE),
        category: DEVICE_FEATURE_CATEGORIES.TEXT,
        type: DEVICE_FEATURE_TYPES.TEXT.SELECT,
        min: 0,
        max: 0,
        read_only: false,
        has_feedback: true,
        keep_history: false,
        supported_options: [
          { value: 'disarmed', label: 'Disarmed', sort_order: 0 },
          { value: 'armed_away', label: 'Armed (away)', sort_order: 1 },
          { value: 'armed_home', label: 'Armed (home)', sort_order: 2 },
        ],
      },
      {
        name: 'Alarm triggered',
        external_id: ids.feature(FEATURE.TRIGGERED),
        category: DEVICE_FEATURE_CATEGORIES.SIREN,
        type: DEVICE_FEATURE_TYPES.SIREN.BINARY,
        min: 0,
        max: 1,
        read_only: true,
        has_feedback: false,
        keep_history: true,
      },
    ],
  };
}

/**
 * Discovery: the devices to publish. An unconfigured or unreachable panel
 * yields no device (and a log line), not an error: the scan simply finds none.
 */
export async function discoverDevices(gladys, config) {
  if (!config.host) {
    logger.info('No host configured: nothing to discover');
    return [];
  }
  try {
    const mac = await ensureMac(createClient(config), config);
    return [buildDevice(gladys, mac)];
  } catch (err) {
    logger.warn(`Discovery failed: ${err.message}`);
    return [];
  }
}

// What `armed` means for each status.
const isArmed = (status) => status !== 'disarmed';
// The `mode` feature keeps the arming mode even while the alarm rings.
function modeOf(status, previous) {
  return status === 'triggered' ? (previous && previous !== 'triggered' ? previous : null) : status;
}

/** Publish the states of the three features for a status. */
export async function publishStatus(gladys, mac, status) {
  const ids = externalIdsFor(gladys, mac);
  const mode = modeOf(status, runtime.lastMode);
  if (mode) runtime.lastMode = mode;
  await gladys.publishState(ids.feature(FEATURE.ARMED), isArmed(status) ? 1 : 0);
  if (mode) await gladys.publishState(ids.feature(FEATURE.MODE), { text: mode });
  await gladys.publishState(ids.feature(FEATURE.TRIGGERED), status === 'triggered' ? 1 : 0);
}

/**
 * Record a freshly read status: publish the states, and fire the scene events
 * on a transition only (never one per read: the core admits 300 events/minute).
 */
export async function applyStatus(gladys, mac, status) {
  const previous = runtime.status;
  runtime.reachable = true;
  runtime.failures = 0;
  await publishStatus(gladys, mac, status);
  if (previous === status) return;
  runtime.status = status;
  runtime.lastChange = new Date();
  gladys.requestWidgetRefresh(WIDGET_KEY);
  // The first read after startup is a baseline, not an event.
  if (previous === null) return;
  const device = externalIdsFor(gladys, mac).device;
  await gladys.publishSceneEvent(STATUS_CHANGED_TRIGGER, {
    device,
    status,
    previous_status: previous,
  });
  if (status === 'triggered') {
    await gladys.publishSceneEvent(ALARM_TRIGGERED_TRIGGER, { device, status });
  }
}

/** One read of the panel, with error handling. */
export async function refresh(gladys, config) {
  const client = createClient(config);
  try {
    const mac = await ensureMac(client, config);
    const { status } = await client.getStatus();
    await applyStatus(gladys, mac, status);
    return status;
  } catch (err) {
    logger.warn(`Read failed: ${err.message}`);
    runtime.failures += 1;
    if (runtime.failures === FAILURES_BEFORE_UNREACHABLE && runtime.mac) {
      runtime.reachable = false;
      gladys.requestWidgetRefresh(WIDGET_KEY);
      await gladys
        .publishSceneEvent(PANEL_UNREACHABLE_TRIGGER, {
          device: externalIdsFor(gladys, runtime.mac).device,
          reason: err.message.slice(0, 200),
        })
        .catch((e) => logger.error('publishSceneEvent failed', e));
    }
    throw err;
  }
}

/**
 * Send a command, then read the panel back and publish what it REALLY reports.
 * Resolves the normalised status after the command.
 */
export async function runCommand(gladys, config, command) {
  const send = COMMANDS[command];
  if (!send) throw new Error(`Unknown command: ${command}`);
  const client = createClient(config);
  await ensureMac(client, config);
  await send(client);
  const { status } = await client.getStatus();
  await applyStatus(gladys, runtime.mac, status);
  return status;
}

/** Gladys controls a feature of the panel. */
export async function onSetValue(gladys, { feature, value, config }) {
  const key = feature.external_id.split(':').pop();
  if (key === FEATURE.ARMED) {
    return runCommand(gladys, config, Number(value) === 1 ? 'arm_away' : 'disarm');
  }
  if (key === FEATURE.MODE) {
    const command = { armed_away: 'arm_away', armed_home: 'arm_home', disarmed: 'disarm' }[value];
    if (!command) throw new Error(`Unsupported mode: ${value}`);
    return runCommand(gladys, config, command);
  }
  throw new Error(`Feature ${feature.external_id} is read-only`);
}

/** Start the monitor loop. Returns its cleanup function. */
export function startMonitor(gladys, config) {
  if (!config.host) {
    logger.info('No host configured: the monitor is not started');
    return () => {};
  }
  const tick = () => refresh(gladys, config).catch(() => {});
  tick();
  const timer = setInterval(tick, config.poll_interval * 1000);
  return () => clearInterval(timer);
}
