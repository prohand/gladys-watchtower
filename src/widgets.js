// -----------------------------------------------------------------------------
// Dashboard widget (manifest `widgets`): the Watchtower status at a glance.
//
// The content is computed from the monitor's last reading rather than bound
// to the device features: the widget works even when the user never adds the
// Watchtower device. The monitor nudges it (requestWidgetRefresh) whenever
// what it shows changes, the TTL is only a safety net.
//
// Each entry of WIDGETS, keyed by the widget `key`, exposes:
//   - get(monitor, { settings, language, units }): the content;
//   - action(monitor, { actionKey, params }): a tapped `button`.
// -----------------------------------------------------------------------------

import {
  createLogger,
  WIDGET_BUTTON_STYLES,
  WIDGET_COLORS,
} from '@gladysassistant/integration-sdk';
import { errorMessage, updateMessage } from './messages.js';
import { SCAN_RESULTS, scanResult } from './monitor.js';

const logger = createLogger({ name: 'widgets' });

// Widget key, as declared in the manifest `widgets` field.
export const STATUS_WIDGET = 'watchtower_status';

// Keys of the `button` actions the content declares.
export const STATUS_WIDGET_ACTIONS = { UPDATE: 'update' };

// The manifest gives the widget actions 60 s (`action_timeout_seconds`).
export const WIDGET_UPDATE_WAIT_MS = 45_000;

const TEXTS = {
  checked: { en: 'Checked', fr: 'Vérifiés', de: 'Geprüft', es: 'Revisados' },
  updated: { en: 'Updated', fr: 'Mis à jour', de: 'Aktualisiert', es: 'Actualizados' },
  failed: { en: 'Failed', fr: 'En échec', de: 'Fehlgeschlagen', es: 'Fallidos' },
  watchtower: { en: 'Watchtower', fr: 'Watchtower', de: 'Watchtower', es: 'Watchtower' },
  online: { en: 'Online', fr: 'En ligne', de: 'Online', es: 'En línea' },
  offline: { en: 'Offline', fr: 'Hors ligne', de: 'Offline', es: 'Sin conexión' },
  waiting: { en: 'Connecting…', fr: 'Connexion…', de: 'Verbindung…', es: 'Conectando…' },
  notConfigured: {
    en: 'Not configured',
    fr: 'Non configuré',
    de: 'Nicht konfiguriert',
    es: 'No configurado',
  },
  lastScan: {
    en: 'Last scan',
    fr: 'Dernier passage',
    de: 'Letzter Durchlauf',
    es: 'Última pasada',
  },
  scansTotal: {
    en: 'Scans since start',
    fr: 'Passages depuis le démarrage',
    de: 'Durchläufe seit dem Start',
    es: 'Pasadas desde el inicio',
  },
  scansSkipped: {
    en: 'Scans skipped',
    fr: 'Passages ignorés',
    de: 'Übersprungene Durchläufe',
    es: 'Pasadas omitidas',
  },
  update: { en: 'Update', fr: 'Mise à jour', de: 'Aktualisierung', es: 'Actualización' },
  updateRunning: { en: 'Running', fr: 'En cours', de: 'Läuft', es: 'En curso' },
  updateFailed: { en: 'Failed', fr: 'Échouée', de: 'Fehlgeschlagen', es: 'Fallida' },
  updateNow: {
    en: 'Update now',
    fr: 'Mettre à jour',
    de: 'Jetzt aktualisieren',
    es: 'Actualizar ahora',
  },
};

const SCAN_RESULT_ITEMS = {
  [SCAN_RESULTS.NO_UPDATE]: {
    value: { en: 'Up to date', fr: 'À jour', de: 'Aktuell', es: 'Al día' },
    color: WIDGET_COLORS.SUCCESS,
  },
  [SCAN_RESULTS.UPDATED]: {
    value: {
      en: 'Containers updated',
      fr: 'Conteneurs mis à jour',
      de: 'Container aktualisiert',
      es: 'Contenedores actualizados',
    },
    color: WIDGET_COLORS.INFO,
  },
  [SCAN_RESULTS.FAILED]: {
    value: {
      en: 'Some updates failed',
      fr: 'Des mises à jour ont échoué',
      de: 'Aktualisierungen fehlgeschlagen',
      es: 'Algunas actualizaciones fallaron',
    },
    color: WIDGET_COLORS.DANGER,
  },
};

function connectionItem(snapshot) {
  if (!snapshot.configured) {
    return { value: TEXTS.notConfigured, color: WIDGET_COLORS.WARNING };
  }
  if (snapshot.online === null) {
    return { value: TEXTS.waiting, color: WIDGET_COLORS.NEUTRAL };
  }
  return snapshot.online
    ? { value: TEXTS.online, color: WIDGET_COLORS.SUCCESS }
    : { value: TEXTS.offline, color: WIDGET_COLORS.DANGER };
}

function tile(label, icon, value, color) {
  return { type: 'value', label, icon, value, color };
}

/** The widget content, from a monitor snapshot. */
export function buildStatusContent(snapshot) {
  const { metrics } = snapshot;
  const components = [];
  if (metrics) {
    components.push(
      tile(TEXTS.checked, 'search', metrics.scanned, WIDGET_COLORS.NEUTRAL),
      tile(
        TEXTS.updated,
        'refresh-cw',
        metrics.updated,
        metrics.updated > 0 ? WIDGET_COLORS.INFO : WIDGET_COLORS.NEUTRAL,
      ),
      tile(
        TEXTS.failed,
        'alert-triangle',
        metrics.failed,
        metrics.failed > 0 ? WIDGET_COLORS.DANGER : WIDGET_COLORS.SUCCESS,
      ),
    );
  }

  const items = [{ label: TEXTS.watchtower, icon: 'anchor', ...connectionItem(snapshot) }];
  if (metrics) {
    items.push(
      { label: TEXTS.lastScan, icon: 'eye', ...SCAN_RESULT_ITEMS[scanResult(metrics)] },
      {
        label: TEXTS.scansTotal,
        icon: 'activity',
        value: metrics.scansTotal,
        color: WIDGET_COLORS.NEUTRAL,
      },
      {
        label: TEXTS.scansSkipped,
        icon: 'skip-forward',
        value: metrics.scansSkipped,
        color: metrics.scansSkipped > 0 ? WIDGET_COLORS.WARNING : WIDGET_COLORS.NEUTRAL,
      },
    );
  }
  if (snapshot.updating) {
    items.push({
      label: TEXTS.update,
      icon: 'download',
      value: TEXTS.updateRunning,
      color: WIDGET_COLORS.INFO,
    });
  } else if (snapshot.lastUpdateError) {
    items.push({
      label: TEXTS.update,
      icon: 'download',
      value: TEXTS.updateFailed,
      color: WIDGET_COLORS.DANGER,
    });
  }
  components.push({ type: 'status', items });

  if (snapshot.configured) {
    components.push({
      type: 'button',
      label: TEXTS.updateNow,
      icon: 'download-cloud',
      style: WIDGET_BUTTON_STYLES.PRIMARY,
      // An update restarts containers: ask before, a dashboard can hang on a wall.
      action: { key: STATUS_WIDGET_ACTIONS.UPDATE, confirm: true },
    });
  }

  return {
    // The monitor nudges the widget on every change: the TTL is a safety net.
    ttl_seconds: 300,
    components,
  };
}

export const WIDGETS = {
  [STATUS_WIDGET]: {
    async get(monitor) {
      logger.debug(`onWidgetGet <- ${STATUS_WIDGET}`);
      return buildStatusContent(monitor.snapshot());
    },

    // Resolve the toast (≤ 200 characters). The core then drops the cached
    // content, and every open dashboard refetches it.
    async action(monitor, { actionKey }) {
      logger.info(`onWidgetAction <- ${STATUS_WIDGET}.${actionKey}`);
      if (actionKey !== STATUS_WIDGET_ACTIONS.UPDATE) {
        // Throwing acks the action as failed: the message reaches the user.
        throw new Error(`Unknown widget action: ${actionKey}`);
      }
      try {
        return updateMessage(await monitor.runUpdate({ waitMs: WIDGET_UPDATE_WAIT_MS }));
      } catch (err) {
        return errorMessage(err);
      }
    },
  },
};

/**
 * Freshness nudge: ask the core to re-pull every widget now instead of
 * waiting for the content TTL (rate-limited core-side to 1 per 10 s per
 * widget, dropped silently while disconnected).
 */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
