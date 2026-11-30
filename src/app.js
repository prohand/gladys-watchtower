// -----------------------------------------------------------------------------
// SDK wiring: registers every handler on a GladysIntegration instance. Kept
// out of index.js so the tests run the very same wiring against the SDK's
// fake Gladys (createFakeGladys) and a fake Watchtower (injected `fetch`).
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { MANIFEST_ACTIONS } from './actions.js';
import { normalizeConfig } from './config.js';
import { buildDiscoveredDevices } from './devices/index.js';
import { createMonitor } from './monitor.js';
import { SCENE_ACTIONS } from './scenes.js';
import { refreshWidgets, WIDGETS } from './widgets.js';

const defaultLogger = createLogger({ name: 'app' });

/**
 * Register the handlers. Call before `gladys.connect()`.
 * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
 * @param {{ fetch?: typeof fetch, logger?: object }} [options]
 * @returns {{ monitor: ReturnType<typeof createMonitor> }}
 */
export function registerHandlers(gladys, { fetch, logger = defaultLogger } = {}) {
  const monitor = createMonitor(gladys, { fetch, logger });

  // The widget content follows the monitor: re-pull it when it changes.
  monitor.onChange(() => refreshWidgets(gladys));

  // --- Discovery: Gladys asks for the list of devices ------------------------
  gladys.onScanRequest(async () => {
    await gladys.publishDiscoveredDevices(buildDiscoveredDevices(gladys));
  });

  // --- Manifest actions: buttons of the Configuration screen -----------------
  for (const [key, handler] of Object.entries(MANIFEST_ACTIONS)) {
    gladys.onAction(key, (fields) => handler(monitor, fields));
  }

  // --- Scene actions ---------------------------------------------------------
  for (const [key, handler] of Object.entries(SCENE_ACTIONS)) {
    gladys.onSceneAction(key, (fields) => handler(monitor, fields));
  }

  // --- Dashboard widgets -----------------------------------------------------
  for (const [key, widget] of Object.entries(WIDGETS)) {
    gladys.onWidgetGet(key, (request) => widget.get(monitor, request));
    gladys.onWidgetAction(key, (actionKey, params, { settings } = {}) =>
      widget.action(monitor, { actionKey, params, settings }),
    );
  }

  // --- Configuration updated by the user -------------------------------------
  gladys.onConfigUpdated(async (newConfig) => {
    logger.info('Configuration updated');
    monitor.setConfig(normalizeConfig(newConfig));
    // Read the (maybe new) Watchtower now, at the (maybe new) interval.
    await monitor.start();
  });

  // --- Connection lifecycle --------------------------------------------------
  gladys.on('connected', async () => {
    try {
      monitor.setConfig(normalizeConfig(await gladys.getConfig()));
      // publishDiscoveredDevices is idempotent (upsert by external_id).
      await gladys.publishDiscoveredDevices(buildDiscoveredDevices(gladys));
      // The nudges sent while the socket was down were dropped.
      refreshWidgets(gladys);
      await monitor.start();
    } catch (err) {
      logger.error('Post-connection initialization failed', err);
      await gladys
        .setConnectionStatus(false, {
          en: 'Initialization failed, check the integration logs.',
          fr: "L'initialisation a échoué, consultez les journaux de l'intégration.",
          de: 'Die Initialisierung ist fehlgeschlagen, prüfen Sie die Protokolle der Integration.',
          es: 'La inicialización falló, consulte los registros de la integración.',
        })
        .catch(() => {});
    }
  });

  // Gladys is unreachable: no point reading Watchtower until it is back (the
  // scans in between are still reported, the counters keep them).
  gladys.on('disconnected', () => monitor.stop());

  return { monitor };
}
