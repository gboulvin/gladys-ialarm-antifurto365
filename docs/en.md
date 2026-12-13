# iAlarm (Antifurto365)

Arm, disarm and monitor your iAlarm / Antifurto365 alarm panel from Gladys, over your local network.

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **iAlarm (Antifurto365)** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

Open the **Configuration** tab and fill in:

- **Panel IP address**: the local address of the panel (give it a fixed IP in your router);
- **Panel port**: 18034 unless you changed it;
- **Refresh interval**: how often the panel is read (30 s by default, 10 s minimum).

Use **Test the connection** to check the address. The panel is reached directly on your network (no account, no cloud). Do not keep the iAlarm mobile app open at the same time: the panel accepts few simultaneous connections.

## Usage

Open the **Discovery** tab and add the panel (it is identified by its MAC address). It exposes three features:

- **Armed** (switch): on arms the panel (away), off disarms it;
- **Mode**: disarmed, armed (away) or armed (home);
- **Alarm triggered**: on while an armed panel has a zone in alarm.

The state is read from the panel at every refresh interval and after each command.

## Scenes and dashboards

**Triggers**: _Alarm status changed_ (filter on the new status), _Alarm triggered_ and _Panel unreachable_ (after three failed reads).

**Actions**: arm (away), arm (home), disarm, cancel the alarm, read the status. Each returns the resulting `status`.

**Widget**: _Alarm_ shows the status (green disarmed, blue armed, red alarm) with buttons to arm, disarm and cancel the alarm.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/gboulvin/gladys-ialarm-antifurto365/issues).
