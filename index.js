// -----------------------------------------------------------------------------
// Entry point of the Watchtower integration for Gladys Assistant.
//
// The SDK reads GLADYS_HOST_API_URL, GLADYS_INTEGRATION_TOKEN and
// GLADYS_INTEGRATION_SELECTOR, provided by the Gladys supervisor to the
// container. Every handler is registered by src/app.js, before connect().
// -----------------------------------------------------------------------------

import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { registerHandlers } from './src/app.js';

const gladys = new GladysIntegration();
const { monitor } = registerHandlers(gladys);

// SIGTERM/SIGINT from the supervisor: stop reading Watchtower, then the SDK
// disconnects cleanly and exits with code 0.
gladys.handleShutdown((signal) => {
  logger.info(`Received ${signal} -> graceful shutdown`);
  monitor.stop();
});

logger.info('Starting the Watchtower integration...');
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
