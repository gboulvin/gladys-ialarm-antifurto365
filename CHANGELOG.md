# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.1] - 2026-12-24

### Security

- Runtime dependency `ws` updated to 8.23.4 (GHSA-37g9-w4hg-h9qr: memory exhaustion through unbounded automatic pong replies).

## [1.1.0] - 2026-12-13

### Added

- Local iAlarm / Antifurto365 control panel support (TCP, port 18034, no account, no cloud): one alarm panel device identified by its MAC address, with `Armed` (switch), `Mode` (disarmed / armed away / armed home) and `Alarm triggered` features.
- Scene triggers: alarm status changed, alarm triggered, panel unreachable.
- Scene actions: arm (away), arm (home), disarm, cancel the alarm, read the status.
- Dashboard widget showing the alarm status with arm, disarm and cancel buttons.
- "Test the connection" action in the Configuration screen.
- Documentation and manifest texts in English, French, German and Spanish; new cover image.

### Changed

- The SDK `@gladysassistant/integration-sdk` is at its latest version (0.16.1).

### Removed

- The demonstration devices, weather provider and example triggers, actions and widget of the template.

[Unreleased]: https://github.com/gboulvin/gladys-ialarm-antifurto365/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/gboulvin/gladys-ialarm-antifurto365/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/gboulvin/gladys-ialarm-antifurto365/releases/tag/v1.1.0
