// -----------------------------------------------------------------------------
// Entry point of the Gladys external integration: SDK wiring only. The iAlarm
// logic lives in src/ (protocol client, device, scenes, widget).
//
// Environment variables provided by the Gladys supervisor (read by the SDK):
// GLADYS_HOST_API_URL, GLADYS_INTEGRATION_TOKEN, GLADYS_INTEGRATION_SELECTOR.
// -----------------------------------------------------------------------------

import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { normalizeConfig } from './src/config.js';
import { discoverDevices, onSetValue, startMonitor } from './src/devices/index.js';
import { createClient, ensureMac, resetRuntime } from './src/devices/alarmPanel.js';
import { SCENE_ACTIONS } from './src/scenes.js';
import { WIDGETS, refreshWidgets } from './src/widgets.js';
import { statusName } from './src/ialarm.js';

const gladys = new GladysIntegration();

// Current configuration (hot-reloaded via onConfigUpdated).
let config = normalizeConfig();

// Cleanup of the monitor loop.
let stopMonitor = () => {};

function restartMonitor() {
  stopMonitor();
  stopMonitor = startMonitor(gladys, config);
}

// --- Discovery ---------------------------------------------------------------
gladys.onScanRequest(async () => {
  logger.info('onScanRequest -> publishing discovered devices');
  await gladys.publishDiscoveredDevices(await discoverDevices(gladys, config));
});

// --- Command: the user acts on a controllable feature ------------------------
gladys.onSetValue(async (device, feature, value) => {
  logger.info(`onSetValue <- ${feature.external_id} = ${value}`);
  await onSetValue(gladys, { device, feature, value, config });
});

// --- Manifest action: "Test the connection" button ---------------------------
gladys.onAction('test_connection', async () => {
  if (!config.host) {
    return {
      en: 'Fill in the panel address first.',
      fr: "Renseignez d'abord l'adresse de la centrale.",
      de: 'Geben Sie zuerst die Adresse der Zentrale ein.',
      es: 'Indique primero la dirección de la central.',
    };
  }
  const client = createClient(config);
  const mac = await ensureMac(client, config);
  const status = statusName(await client.getDevStatus());
  return {
    en: `Connected to the panel ${mac} (state: ${status}).`,
    fr: `Connecté à la centrale ${mac} (état : ${status}).`,
    de: `Mit der Zentrale ${mac} verbunden (Status: ${status}).`,
    es: `Conectado a la central ${mac} (estado: ${status}).`,
  };
});

// --- Scene actions -----------------------------------------------------------
for (const [actionKey, handler] of Object.entries(SCENE_ACTIONS)) {
  gladys.onSceneAction(actionKey, (fields) => handler(gladys, { fields, config }));
}

// --- Dashboard widgets -------------------------------------------------------
for (const [widgetKey, widget] of Object.entries(WIDGETS)) {
  gladys.onWidgetGet(widgetKey, (request) => widget.get(gladys, { ...request, config }));
  if (typeof widget.action === 'function') {
    gladys.onWidgetAction(widgetKey, (actionKey, params, { settings }) =>
      widget.action(gladys, { actionKey, params, settings, config }),
    );
  }
}

// --- Configuration updated by the user ---------------------------------------
gladys.onConfigUpdated(async (newConfig) => {
  logger.info('onConfigUpdated -> new configuration received');
  config = normalizeConfig(newConfig);
  resetRuntime();
  await gladys.publishDiscoveredDevices(await discoverDevices(gladys, config));
  restartMonitor();
  refreshWidgets(gladys);
});

// --- Connection lifecycle ----------------------------------------------------
gladys.on('connected', async () => {
  try {
    config = normalizeConfig(await gladys.getConfig());
    await gladys.publishDiscoveredDevices(await discoverDevices(gladys, config));
    restartMonitor();
    refreshWidgets(gladys);
    // Application-level status shown in the Configuration screen.
    await gladys.setConnectionStatus(
      Boolean(config.host),
      config.host
        ? undefined
        : {
            en: 'Set the address of the alarm panel in the configuration.',
            fr: "Renseignez l'adresse de la centrale dans la configuration.",
            de: 'Geben Sie die Adresse der Alarmzentrale in der Konfiguration an.',
            es: 'Indique la dirección de la central de alarma en la configuración.',
          },
    );
  } catch (err) {
    logger.error('Post-connection initialization failed', err);
    await gladys
      .setConnectionStatus(false, {
        en: 'Initialization failed, check the integration logs.',
        fr: "L'initialisation a échoué, consultez les logs de l'intégration.",
        de: 'Die Initialisierung ist fehlgeschlagen, prüfen Sie die Logs der Integration.',
        es: 'La inicialización ha fallado, consulte los registros de la integración.',
      })
      .catch(() => {});
  }
});

gladys.on('disconnected', () => {
  stopMonitor();
  stopMonitor = () => {};
});

// --- Graceful shutdown -------------------------------------------------------
gladys.handleShutdown((signal) => {
  logger.info(`Received ${signal} -> graceful shutdown`);
  stopMonitor();
});

// --- Startup -----------------------------------------------------------------
logger.info('Starting the iAlarm (Antifurto365) integration...');
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
