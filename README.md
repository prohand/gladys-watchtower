# Watchtower

Follow the container updates made by [Watchtower](https://containrrr.dev/watchtower/) and start them from [Gladys Assistant](https://gladysassistant.com).

An external integration built with the official SDK [`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js) (`^0.16.1`), from the [official JavaScript template](https://github.com/GladysAssistant/integration-template-js). It talks to the Watchtower HTTP API on the local network only:

- a **Watchtower** device: containers checked, updated and failed at the last scan, scan counters;
- scene triggers **scan completed** and **online / offline**, scene actions **update the containers** and **read the status**;
- a **dashboard widget** with an "Update now" button.

## Install

From Gladys: **Integrations** → external integrations store → **Watchtower** → **Install**. Watchtower must run with `WATCHTOWER_HTTP_API_METRICS=true`, `WATCHTOWER_HTTP_API_UPDATE=true`, `WATCHTOWER_HTTP_API_PERIODIC_POLLS=true` and a `WATCHTOWER_HTTP_API_TOKEN`, port 8080 published.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

## Develop

```bash
npm install
npm test
npm run lint
npm run format:check
```

The tests run the real wiring against the SDK's fake Gladys and a fake Watchtower (`test/helpers/`): no network.

Edit in the browser: https://github.dev/prohand/gladys-watchtower · Open in a codespace: https://codespaces.new/prohand/gladys-watchtower

The Docker image is published by the **Release** workflow as `ghcr.io/prohand/gladys-watchtower:1.0.0`. SDK reference: [SDK README](https://github.com/GladysAssistant/integration-sdk-js#readme). Manifest and release process: [template README](https://github.com/GladysAssistant/integration-template-js#readme).

## License

[Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0)
