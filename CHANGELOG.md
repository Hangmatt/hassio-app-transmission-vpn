# Changelog

## [1.4.4]

### Added

- experiment to auto-update the peer-port after launching transmission-daemon with the VPN running on router

### Changed

- removed build.json & integrated these options in Dockerfile

## [1.3.1] - 2026-11-01

### Fixed

- Disable the add-on base image init wrapper to avoid `s6-overlay-suexec: fatal: can only run as pid 1` on Home Assistant.

## [1.3.0] - 2026-11-01

### Added

- Proton VPN OpenVPN lifecycle with optional kill switch.
- Optional Proton NAT-PMP port forwarding with automatic Transmission peer-port updates.
- Documentation for Home Assistant ingress, local port 9091, VPN setup, and security.

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](http://keepachangelog.com/en/1.0.0/)
and this project adheres to [Semantic Versioning](http://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Hardened Proton NAT-PMP renewal, RPC verification, VPN hook ownership, kill-switch recovery, and health checks.
- Rewritten the README and add-on guide with step-by-step setup, option explanations, and troubleshooting.

### Changed

- Disable IPv6 inside the add-on network namespace and require IPv4-capable OpenVPN profiles.
- Bump the add-on version to 1.4.5 for the IPv4-only test build.
- Read nested web UI and OpenVPN credentials from their declared options.
- Use `local-port` consistently for Transmission's local peer port, including VPN reconnects.
- Map the web UI host port by default and add the missing UDP peer-port mapping.
- Use the Home Assistant host address for the health check.
- Correct the app configuration mount type to `app_config`.
- Stop tracking the local Transmission settings file.
- Added fixed TCP/UDP 51413 host mappings for local peer forwarding; Proton's assigned port remains authoritative while VPN forwarding is active.
- Set Transmission's peer port to the configured local default when `local_port_forwarding` is enabled.
- Removed fixed 51413 host mappings; Proton's assigned peer port is authoritative.
- Enabled Transmission RPC authentication by default.
- Disabled Transmission's built-in port forwarding so Proton NAT-PMP forwarding remains authoritative.
- Documented the requirement to update this changelog with every version, commit, and push.
- Maintained multi-path OpenVPN configuration support.
- Maintained restrictive permissions for generated VPN credentials.
- Updated repository and add-on metadata for the Hangmatt fork.

## [1.4.0] - 2026-11-01

### Added

- Production VPN healthcheck and CI validation workflow.

### Changed

- Made Proton's assigned NAT-PMP port authoritative and hardened reconnect handling.

## [1.2.0] - 2018-08-24

### Added

- Parameters requirements

### Changed

- Refactoring

## [1.1.0] - 2018-08-24

### Added

- OpenVPN support

## [1.0.0] - 2018-08-23

### Added

- Working transmission client
