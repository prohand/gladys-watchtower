// Runs the real wiring (src/app.js) against the SDK's fake Gladys and a fake
// Watchtower: what the tests check is what Gladys would receive.

import { createLogger } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../../src/app.js';
import { createFakeWatchtower, TOKEN, URL_BASE } from './fake-watchtower.js';

export const CONFIG = { url: URL_BASE, api_token: TOKEN, poll_frequency: 300 };

export async function setup({ config = CONFIG, metrics } = {}) {
  const watchtower = createFakeWatchtower({ metrics });
  const gladys = createFakeGladys({ config });
  const { monitor } = registerHandlers(gladys, {
    fetch: watchtower.fetch,
    logger: createLogger({ level: 'silent' }),
  });
  await gladys.connect();
  return {
    gladys,
    watchtower,
    monitor,
    async cleanup() {
      watchtower.release();
      await monitor.whenUpdateDone();
      await gladys.disconnect();
    },
  };
}
