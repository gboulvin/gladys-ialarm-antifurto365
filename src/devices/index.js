// -----------------------------------------------------------------------------
// Device registry. The integration has a single device type, the iAlarm /
// Antifurto365 control panel (src/devices/alarmPanel.js): this module is the
// one place index.js imports the device code from.
// -----------------------------------------------------------------------------

export { SCENE_TRIGGER_KEYS, discoverDevices, onSetValue, startMonitor } from './alarmPanel.js';
