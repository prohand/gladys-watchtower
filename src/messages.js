// -----------------------------------------------------------------------------
// User-facing texts shown by the code (connection status, action messages,
// widget toasts), in the four languages of the manifest. Gladys picks the
// user's language from these multi-language objects, `en` being the fallback.
// -----------------------------------------------------------------------------

import { WATCHTOWER_ERRORS } from './watchtower.js';

// Why the integration cannot read Watchtower, per error code.
const ERROR_MESSAGES = {
  [WATCHTOWER_ERRORS.NOT_CONFIGURED]: {
    en: 'Enter the Watchtower address and API token in the configuration.',
    fr: "Renseignez l'adresse et le jeton d'API de Watchtower dans la configuration.",
    de: 'Geben Sie die Adresse und das API-Token von Watchtower in der Konfiguration ein.',
    es: 'Introduzca la dirección y el token de API de Watchtower en la configuración.',
  },
  [WATCHTOWER_ERRORS.UNAUTHORIZED]: {
    en: 'Watchtower refused the API token: check WATCHTOWER_HTTP_API_TOKEN.',
    fr: "Watchtower a refusé le jeton d'API : vérifiez WATCHTOWER_HTTP_API_TOKEN.",
    de: 'Watchtower hat das API-Token abgelehnt: prüfen Sie WATCHTOWER_HTTP_API_TOKEN.',
    es: 'Watchtower rechazó el token de API: compruebe WATCHTOWER_HTTP_API_TOKEN.',
  },
  [WATCHTOWER_ERRORS.API_DISABLED]: {
    en: 'This Watchtower API is disabled: set WATCHTOWER_HTTP_API_METRICS and WATCHTOWER_HTTP_API_UPDATE to true.',
    fr: 'Cette API de Watchtower est désactivée : passez WATCHTOWER_HTTP_API_METRICS et WATCHTOWER_HTTP_API_UPDATE à true.',
    de: 'Diese Watchtower-API ist deaktiviert: setzen Sie WATCHTOWER_HTTP_API_METRICS und WATCHTOWER_HTTP_API_UPDATE auf true.',
    es: 'Esta API de Watchtower está desactivada: ponga WATCHTOWER_HTTP_API_METRICS y WATCHTOWER_HTTP_API_UPDATE a true.',
  },
  [WATCHTOWER_ERRORS.NOT_WATCHTOWER]: {
    en: 'The address answers, but it is not Watchtower: check the address and port.',
    fr: "L'adresse répond, mais ce n'est pas Watchtower : vérifiez l'adresse et le port.",
    de: 'Die Adresse antwortet, aber es ist nicht Watchtower: prüfen Sie Adresse und Port.',
    es: 'La dirección responde, pero no es Watchtower: compruebe la dirección y el puerto.',
  },
  [WATCHTOWER_ERRORS.TIMEOUT]: {
    en: 'Watchtower did not answer in time.',
    fr: "Watchtower n'a pas répondu à temps.",
    de: 'Watchtower hat nicht rechtzeitig geantwortet.',
    es: 'Watchtower no respondió a tiempo.',
  },
  [WATCHTOWER_ERRORS.UNREACHABLE]: {
    en: 'Watchtower is unreachable: check the address and that its port is published.',
    fr: 'Watchtower est injoignable : vérifiez l’adresse et que son port est publié.',
    de: 'Watchtower ist nicht erreichbar: prüfen Sie die Adresse und ob sein Port veröffentlicht ist.',
    es: 'Watchtower no es accesible: compruebe la dirección y que su puerto esté publicado.',
  },
  [WATCHTOWER_ERRORS.HTTP_ERROR]: {
    en: 'Watchtower answered with an error, see its logs.',
    fr: 'Watchtower a répondu par une erreur, consultez ses journaux.',
    de: 'Watchtower hat mit einem Fehler geantwortet, siehe seine Protokolle.',
    es: 'Watchtower respondió con un error, consulte sus registros.',
  },
};

/** Multi-language explanation of a Watchtower error (any error accepted). */
export function errorMessage(err) {
  return ERROR_MESSAGES[err?.code] ?? ERROR_MESSAGES[WATCHTOWER_ERRORS.HTTP_ERROR];
}

/** "Connected: 12 containers scanned at the last check." */
export function connectionOkMessage(metrics) {
  return {
    en: `Connected to Watchtower: ${metrics.scanned} containers checked at the last scan, ${metrics.scansTotal} scans since it started.`,
    fr: `Connecté à Watchtower : ${metrics.scanned} conteneurs vérifiés au dernier passage, ${metrics.scansTotal} passages depuis son démarrage.`,
    de: `Mit Watchtower verbunden: ${metrics.scanned} Container beim letzten Durchlauf geprüft, ${metrics.scansTotal} Durchläufe seit dem Start.`,
    es: `Conectado a Watchtower: ${metrics.scanned} contenedores revisados en la última pasada, ${metrics.scansTotal} pasadas desde su inicio.`,
  };
}

/** Outcome of an update the user started (manifest action, widget button). */
export function updateMessage(result) {
  if (!result.started) {
    return ALREADY_UPDATING_MESSAGE;
  }
  if (!result.completed) {
    return {
      en: 'The update is still running in the background: the results will show up when Watchtower is done.',
      fr: "La mise à jour continue en arrière-plan : les résultats s'afficheront quand Watchtower aura fini.",
      de: 'Die Aktualisierung läuft im Hintergrund weiter: die Ergebnisse erscheinen, sobald Watchtower fertig ist.',
      es: 'La actualización sigue en segundo plano: los resultados aparecerán cuando Watchtower termine.',
    };
  }
  if (!result.metrics) {
    return {
      en: 'Update done.',
      fr: 'Mise à jour terminée.',
      de: 'Aktualisierung fertig.',
      es: 'Actualización terminada.',
    };
  }
  const { scanned, updated, failed } = result.metrics;
  return {
    en: `Update done: ${updated} updated, ${failed} failed, ${scanned} checked.`,
    fr: `Mise à jour terminée : ${updated} mis à jour, ${failed} en échec, ${scanned} vérifiés.`,
    de: `Aktualisierung fertig: ${updated} aktualisiert, ${failed} fehlgeschlagen, ${scanned} geprüft.`,
    es: `Actualización terminada: ${updated} actualizados, ${failed} fallidos, ${scanned} revisados.`,
  };
}

export const ALREADY_UPDATING_MESSAGE = {
  en: 'An update is already running.',
  fr: 'Une mise à jour est déjà en cours.',
  de: 'Eine Aktualisierung läuft bereits.',
  es: 'Ya hay una actualización en curso.',
};
