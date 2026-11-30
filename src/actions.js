// -----------------------------------------------------------------------------
// Manifest actions: buttons of the Configuration screen (manifest `actions`).
//
// Each handler resolves the message shown under the button, a multi-language
// object. A failure is explained the same way rather than thrown, so the user
// reads it in their language.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { connectionOkMessage, errorMessage, updateMessage } from './messages.js';
import { parseImages, WATCHTOWER_ERRORS } from './watchtower.js';

const logger = createLogger({ name: 'actions' });

// The manifest gives these actions 120 s (`timeout_seconds`): stop waiting
// for Watchtower before, and let a longer update finish in the background.
export const ACTION_UPDATE_WAIT_MS = 100_000;

export const MANIFEST_ACTIONS = {
  async test_connection(monitor) {
    logger.info('Action test_connection');
    const snapshot = await monitor.refresh();
    if (!snapshot.online) {
      return errorMessage({ code: snapshot.error ?? WATCHTOWER_ERRORS.HTTP_ERROR });
    }
    return connectionOkMessage(snapshot.metrics);
  },

  async update_now(monitor, fields) {
    const images = parseImages(fields?.images);
    logger.info('Action update_now');
    try {
      return updateMessage(await monitor.runUpdate({ images, waitMs: ACTION_UPDATE_WAIT_MS }));
    } catch (err) {
      return errorMessage(err);
    }
  },
};
