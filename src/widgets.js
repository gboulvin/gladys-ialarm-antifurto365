// -----------------------------------------------------------------------------
// Dashboard widget (manifest `widgets`): the alarm state at a glance, with
// shortcut buttons. Content is declarative (no HTML); multi-language objects
// are picked by the core.
// -----------------------------------------------------------------------------

import { createLogger, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { COMMANDS, runCommand, runtime } from './devices/alarmPanel.js';

const logger = createLogger({ name: 'widgets' });

export const ALARM_STATUS_WIDGET = 'alarm_status';

const STATUS_VIEW = {
  disarmed: {
    color: WIDGET_COLORS.SUCCESS,
    value: { en: 'Disarmed', fr: 'Désarmée', de: 'Unscharf', es: 'Desarmada' },
  },
  armed_away: {
    color: WIDGET_COLORS.PRIMARY,
    value: {
      en: 'Armed (away)',
      fr: 'Armée (absent)',
      de: 'Scharf (abwesend)',
      es: 'Armada (ausente)',
    },
  },
  armed_home: {
    color: WIDGET_COLORS.INFO,
    value: {
      en: 'Armed (home)',
      fr: 'Armée (présent)',
      de: 'Scharf (anwesend)',
      es: 'Armada (en casa)',
    },
  },
  triggered: {
    color: WIDGET_COLORS.DANGER,
    value: {
      en: 'ALARM TRIGGERED',
      fr: 'ALARME DÉCLENCHÉE',
      de: 'ALARM AUSGELÖST',
      es: 'ALARMA ACTIVADA',
    },
  },
};
const UNKNOWN_VIEW = {
  color: WIDGET_COLORS.NEUTRAL,
  value: { en: 'Unknown', fr: 'Inconnu', de: 'Unbekannt', es: 'Desconocido' },
};
const UNREACHABLE_VIEW = {
  color: WIDGET_COLORS.DANGER,
  value: { en: 'Unreachable', fr: 'Injoignable', de: 'Nicht erreichbar', es: 'Inaccesible' },
};

const BUTTONS = [
  {
    command: 'arm_away',
    icon: 'shield',
    style: 'primary',
    label: {
      en: 'Arm (away)',
      fr: 'Armer (absent)',
      de: 'Scharf (abwesend)',
      es: 'Armar (ausente)',
    },
  },
  {
    command: 'arm_home',
    icon: 'home',
    style: 'secondary',
    label: {
      en: 'Arm (home)',
      fr: 'Armer (présent)',
      de: 'Scharf (anwesend)',
      es: 'Armar (en casa)',
    },
  },
  {
    command: 'disarm',
    icon: 'unlock',
    style: 'secondary',
    label: { en: 'Disarm', fr: 'Désarmer', de: 'Unscharf schalten', es: 'Desarmar' },
  },
  {
    command: 'cancel_alarm',
    icon: 'bell-off',
    style: 'danger',
    label: {
      en: 'Cancel the alarm',
      fr: "Annuler l'alarme",
      de: 'Alarm abbrechen',
      es: 'Cancelar la alarma',
    },
  },
];

const TOAST = {
  en: 'Command sent to the alarm panel.',
  fr: "Commande envoyée à la centrale d'alarme.",
  de: 'Befehl an die Alarmzentrale gesendet.',
  es: 'Comando enviado a la central de alarma.',
};

function currentView() {
  if (runtime.reachable === false) return UNREACHABLE_VIEW;
  return STATUS_VIEW[runtime.status] ?? UNKNOWN_VIEW;
}

export const WIDGETS = {
  [ALARM_STATUS_WIDGET]: {
    async get() {
      logger.debug(`onWidgetGet <- ${ALARM_STATUS_WIDGET}`);
      const { value, color } = currentView();
      return {
        // The status changes are nudged by the monitor (see refreshWidgets):
        // the TTL is only a safety net.
        ttl_seconds: 60,
        components: [
          {
            type: 'status',
            items: [
              {
                label: { en: 'Alarm', fr: 'Alarme', de: 'Alarm', es: 'Alarma' },
                icon: 'shield',
                value,
                color,
              },
            ],
          },
          ...BUTTONS.map(({ command, ...button }) => ({
            type: 'button',
            ...button,
            action: { key: command, params: {} },
          })),
        ],
      };
    },

    async action(gladys, { actionKey, config }) {
      logger.info(`onWidgetAction <- ${ALARM_STATUS_WIDGET}.${actionKey}`);
      if (!(actionKey in COMMANDS)) {
        throw new Error(`Unknown widget action: ${actionKey}`);
      }
      await runCommand(gladys, config, actionKey);
      return TOAST;
    },
  },
};

/** Ask the core to re-pull every widget now instead of waiting for the TTL. */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
