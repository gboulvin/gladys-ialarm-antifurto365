// -----------------------------------------------------------------------------
// Scene actions (manifest `scene_actions`): operations a scene author places in
// a scene. Each handler is keyed by the action `key`, receives the resolved
// fields and resolves the declared scalar `outputs`. Throwing fails THIS action
// only (the scene goes on). Scene TRIGGERS are fired by the monitor, see
// src/devices/alarmPanel.js.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { refresh, runCommand } from './devices/alarmPanel.js';

const logger = createLogger({ name: 'scenes' });

const command =
  (name) =>
  async (gladys, { config }) => {
    logger.info(`Scene action ${name}`);
    return { status: await runCommand(gladys, config, name) };
  };

export const SCENE_ACTIONS = {
  arm_away: command('arm_away'),
  arm_home: command('arm_home'),
  disarm: command('disarm'),
  cancel_alarm: command('cancel_alarm'),
  async refresh_status(gladys, { config }) {
    logger.info('Scene action refresh_status');
    return { status: await refresh(gladys, config) };
  },
};
