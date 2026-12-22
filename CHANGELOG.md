# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.1] - 2026-12-22

- Maintenance release, no functional change.

## [1.1.0] - 2026-11-30

### Added

- First version of the Watchtower integration, created from the Gladys JavaScript template.
- Local connection to the Watchtower HTTP API (`/v1/metrics`, `/v1/update`), protected by its API token: address, token and refresh interval in the configuration, connection status in the Configuration screen.
- Watchtower device: containers checked, updated and failed at the last scan, scans since start and scans skipped, with history.
- Configuration actions: test the connection, update the containers now (all of them or some images).
- Scene triggers: Watchtower scan completed (filter on the result) and Watchtower online / offline.
- Scene actions: update the containers (outputs: finished, checked, updated, failed) and read the Watchtower status.
- Dashboard widget: last scan figures, connection, scan counters and an "Update now" button.
- Texts in English, French, German and Spanish; documentation in the four languages.

### Changed

- `@gladysassistant/integration-sdk` checked against the latest release: already at 0.16.1, no upgrade needed.

### Removed

- The template's demo devices, Open-Meteo weather driver, demo scene trigger, scene action and widget.

[Unreleased]: https://github.com/prohand/gladys-watchtower/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/prohand/gladys-watchtower/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/prohand/gladys-watchtower/releases/tag/v1.1.0
