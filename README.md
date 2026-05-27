# ccstatusline-scripts

A personal collection of small Node scripts that ccstatusline's **Custom Command** widget invokes to display extra info in the Claude Code status line on Windows 11.

## Layout

```
ccstatusline-scripts/
  scripts/        # one entry file per status-line widget
    cpu-temp.js
  lib/            # shared helpers reused across scripts
    monitor.js    # OpenHardwareMonitor HTTP client with file cache
  package.json
```

## Prerequisites

- Node.js 18+ (built-in `fetch` and `AbortController`)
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

1. Run `npx ccstatusline@latest` to open the TUI.
2. Add a **Custom Command** widget.
3. Set the command to the absolute Node invocation:

   ```
   node C:\Users\Alec\Dev\personal\ccstatusline-scripts\scripts\cpu-temp.js
   ```

4. Set timeout to `5000` (ms) — see Windows-Defender note below — and toggle **Preserve colors** on if the script emits ANSI colors.
5. Save. The widget output appears immediately in the status line.

### Windows Defender note

On a default Windows 11 install, Defender real-time-scans `node.exe` on every spawn, which adds **2–5 seconds** to script startup. That's well over ccstatusline's default 1 s timeout. Two options:

- **Bump the widget timeout to 5000 ms** (simple, no system changes).
- **Add `node.exe` to Defender's process exclusions** (faster widget, but reduces malware scanning of the Node runtime). In PowerShell as admin:
  ```powershell
  Add-MpPreference -ExclusionProcess "node.exe"
  ```

The script's own work is sub-100 ms once Node has started, so either option is fine.

## Available scripts

| Script | Output | Notes |
| --- | --- | --- |
| `scripts/cpu-temp.js` | `🌡 54°C` (green/yellow/red by threshold) | Reads CPU package temp from OHM. Falls back to `🌡 --°C` if OHM is unreachable. |

## Verifying a script

```powershell
# Standalone — closed stdin so it doesn't wait for Claude's JSON
node C:\Users\Alec\Dev\personal\ccstatusline-scripts\scripts\cpu-temp.js < NUL

# With piped JSON, mimicking ccstatusline's invocation
'{"model":{"display_name":"Opus"}}' | node scripts\cpu-temp.js
```

Both should print one line in well under a second and exit 0.

## Adding a new script

1. Drop a single entry file in `scripts/`.
2. Reuse `lib/monitor.js` for any OHM access — don't duplicate the fetch/cache logic.
3. Drain stdin without awaiting it (ccstatusline pipes Claude session JSON we usually ignore).
4. Swallow all errors and **always exit 0** — a non-zero exit visibly breaks the status line.
5. Keep total runtime under 1 second (the default ccstatusline timeout).
6. Add a row to the table above.
