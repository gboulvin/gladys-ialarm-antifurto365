// -----------------------------------------------------------------------------
// Integration configuration, filled in by the user in Gladys from the
// `config_schema` of the manifest and delivered by the SDK (`getConfig()`,
// `onConfigUpdated`). This module only provides defaults and normalises the
// received object, so the rest of the code never deals with `undefined`.
// -----------------------------------------------------------------------------

import { DEFAULT_PORT } from './ialarm.js';

// MUST stay consistent with the `default` values of the manifest `config_schema`.
export const DEFAULT_CONFIG = {
  host: '',
  port: DEFAULT_PORT,
  // Seconds between two reads of the panel (state publication, scene triggers).
  poll_interval: 30,
};

const MIN_POLL_INTERVAL = 10;

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const port = Number(raw.port ?? DEFAULT_CONFIG.port);
  const interval = Number(raw.poll_interval ?? DEFAULT_CONFIG.poll_interval);
  return {
    ...DEFAULT_CONFIG,
    ...raw,
    host: String(raw.host ?? DEFAULT_CONFIG.host).trim(),
    port: Number.isInteger(port) && port > 0 && port < 65536 ? port : DEFAULT_CONFIG.port,
    poll_interval: Number.isFinite(interval)
      ? Math.max(MIN_POLL_INTERVAL, interval)
      : DEFAULT_CONFIG.poll_interval,
  };
}
