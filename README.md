# ccstatusline-scripts

A personal collection of small Node scripts that ccstatusline's **Custom Command** widget invokes to display extra info in the Claude Code status line on Windows 11.

## Layout

```
ccstatusline-scripts/
  scripts/        # one entry file per status-line widget (each a thin config)
    cpu-temp.js
    cpu-load.js
    gpu-load.js
    cpu-power.js
  lib/            # shared helpers reused across scripts
    monitor.js    # OpenHardwareMonitor HTTP client with file cache
    widget.js     # shared widget runner: OHM-tree lookup, formatting, colors
  package.json
```

## Prerequisites

- Node.js 18+ (current LTS baseline; the scripts use only built-in modules)
- [ccstatusline](https://github.com/sirmalloc/ccstatusline) configured as the Claude Code status line
- OpenHardwareMonitor running with its web server enabled (see below)

## OpenHardwareMonitor setup

Most of these scripts read sensor data from OHM's HTTP server. One-time setup:

1. Download from [github.com/openhardwaremonitor/openhardwaremonitor](https://github.com/openhardwaremonitor/openhardwaremonitor) and install.
2. In OHM: **Options → Remote Web Server → Run** (default port 8085).
3. **Options → Run On Windows Startup** and **Start Minimized** so it's always available.
4. Verify it's reachable:

   ```powershell
   Invoke-RestMethod http://192.168.1.185:8085/data.json | ConvertTo-Json -Depth 5 | Out-Host
   ```

OHM runs on this machine but the scripts address it by its LAN IP (`192.168.1.185`). Override the URL with the `OHM_URL` env var if it moves. Because that IP is a DHCP lease, give the host a reserved/static IP (or set `OHM_URL`) so a lease change doesn't silently drop the widget to `🌡 --°C`.

## Wiring a script into ccstatusline

See **[SETUP.md](SETUP.md)** for the full ccstatusline wiring walkthrough, verification, and troubleshooting. The short version: add a **Custom Command** widget pointing at the absolute `node ...\scripts\cpu-temp.js` path, set the timeout to `5000` ms (see Windows-Defender note below), and enable **Preserve colors**.

### Windows Defender note

On a default Windows 11 install, Defender real-time-scans `node.exe` on every spawn, which adds **2–5 seconds** to script startup. That's well over ccstatusline's default 1 s timeout. Two options:

- **Bump the widget timeout to 5000 ms** (simple, no system changes).
- **Add `node.exe` to Defender's process exclusions** (faster widget, but reduces malware scanning of the Node runtime). In PowerShell as admin:
  ```powershell
  Add-MpPreference -ExclusionProcess "node.exe"
  ```

The script's own work is sub-100 ms once Node has started, so either option is fine.

## Available scripts

All four read OHM via the shared `lib/widget.js` runner, color green/yellow/red by threshold, and fall back to `<icon> --<unit>` if OHM is unreachable.

| Script | Output | Reads | Thresholds |
| --- | --- | --- | --- |
| `scripts/cpu-temp.js` | `🌡 54°C` | CPU package temperature | yellow ≥ 70, red ≥ 90 °C |
| `scripts/cpu-load.js` | `🧠 23%` | CPU total load | yellow ≥ 70, red ≥ 90 % |
| `scripts/gpu-load.js` | `🎮 8%` | GPU core load | yellow ≥ 70, red ≥ 90 % |
| `scripts/cpu-power.js` | `⚡ 12W` | CPU package power | yellow ≥ 20, red ≥ 30 W |

## Verifying a script

```powershell
# Standalone — closed stdin so it doesn't wait for Claude's JSON
node C:\Users\Alec\Dev\personal\ccstatusline-scripts\scripts\cpu-temp.js < NUL

# With piped JSON, mimicking ccstatusline's invocation
'{"model":{"display_name":"Opus"}}' | node scripts\cpu-temp.js
```

Both should print one line in well under a second and exit 0.

## Adding a new script

For an OHM sensor widget, drop a thin config in `scripts/` that calls `runWidget` from
`lib/widget.js` — it handles OHM access, stdin draining, error-swallowing, exit-0, and
color thresholds for you. Example:

```js
import { runWidget } from '../lib/widget.js';

runWidget({
  hardware: 'cpu',            // 'cpu' | 'gpu'
  group: /load/i,            // sensor-group label
  sensor: [/cpu total/i],    // sensor labels, priority order
  icon: '🧠',
  unit: '%',
  thresholds: { yellow: 70, red: 90 }, // omit for no coloring
});
```

Then add a row to the table above and an npm `test:*` script to `package.json`.

If you ever need something `runWidget` can't express, reuse `lib/monitor.js` for OHM
access (don't duplicate the fetch/cache logic), drain stdin without awaiting it, swallow
all errors and **always exit 0** (a non-zero exit visibly breaks the status line), and
keep total runtime under 1 second (the default ccstatusline timeout).
