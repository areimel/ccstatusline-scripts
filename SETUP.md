# Wiring the OHM widgets into ccstatusline

This guide gets the OpenHardwareMonitor widgets showing in your Claude Code status line —
e.g. the CPU-temperature widget as `🌡 NN°C`, colored by how hot the chip is. It's
Windows 11 / PowerShell specific, matching this repo.

Each widget is wired identically: same steps, just a different script path. This walkthrough
uses `cpu-temp.js` as the worked example; the other three (`cpu-load.js`, `gpu-load.js`,
`cpu-power.js`) are wired the same way — add one **Custom Command** widget per script. All
the commands are listed under [Widget commands](#widget-commands) below.

## Before you start

- **Node.js 18+** on your PATH (`node --version`).
- **ccstatusline** installed and set as your Claude Code status line — see [its repo](https://github.com/sirmalloc/ccstatusline).
- **OpenHardwareMonitor running with its web server enabled.** If you haven't done this yet, follow [README → OpenHardwareMonitor setup](README.md#openhardwaremonitor-setup) first. The widget reads sensor data from OHM's HTTP server; without it you'll only ever see `🌡 --°C`.

## Step 0 — sanity-check the script first

Confirm the script works on its own *before* touching ccstatusline. That way, if the widget misbehaves later, you already know whether the script or the wiring is at fault.

```powershell
node C:\Users\Alec\Dev\personal\ccstatusline-scripts\scripts\cpu-temp.js < NUL
```

Expect a single colored line like `🌡 58°C` and exit code 0. If you instead get `🌡 --°C`, the script ran fine but couldn't reach OHM — fix that first (see [Troubleshooting](#troubleshooting)) before wiring the widget, or it'll just show `--°C` in the status line too.

> `< NUL` feeds empty stdin so the script doesn't wait for Claude's session JSON. In PowerShell (where `<` is reserved), run it through cmd instead: `cmd /c "node ...\scripts\cpu-temp.js < NUL"`.

## Wiring steps

1. Open the ccstatusline configuration TUI:

   ```powershell
   npx ccstatusline@latest
   ```

2. Add a **Custom Command** widget (look for an "add widget" / "items" action, then pick **Custom Command** — exact menu wording varies by ccstatusline version).

3. Set the command to the **absolute** Node invocation (ccstatusline parses the command as `argv[0]` + args with no shell, so use the full path):

   ```
   node C:\Users\Alec\Dev\personal\ccstatusline-scripts\scripts\cpu-temp.js
   ```

4. Set the widget **timeout to `5000` ms** (see [Why 5000 ms](#why-the-5000-ms-timeout) below).

5. Enable **Preserve colors** so the green/yellow/red ANSI coloring renders instead of showing as raw escape codes.

6. Save, and position the widget where you want it. The output appears in the status line on the next render.

Repeat steps 2–6 for any of the other widgets, using the matching command from below.

## Widget commands

One **Custom Command** widget per script. Each uses the same settings (5000 ms timeout, **Preserve colors** on).

| Widget | Command | Output |
| --- | --- | --- |
| CPU temp | `node C:\Users\Alec\Dev\personal\ccstatusline-scripts\scripts\cpu-temp.js` | `🌡 54°C` |
| CPU load | `node C:\Users\Alec\Dev\personal\ccstatusline-scripts\scripts\cpu-load.js` | `🧠 23%` |
| GPU load | `node C:\Users\Alec\Dev\personal\ccstatusline-scripts\scripts\gpu-load.js` | `🎮 8%` |
| CPU power | `node C:\Users\Alec\Dev\personal\ccstatusline-scripts\scripts\cpu-power.js` | `⚡ 12W` |

## Why the 5000 ms timeout

On a default Windows 11 install, Windows Defender real-time-scans `node.exe` on every spawn, adding **2–5 seconds** to startup — well over ccstatusline's default 1 s timeout. The script's own work is sub-100 ms; the cost is almost entirely Node startup. So either bump the timeout to 5000 ms (simplest) or exclude `node.exe` from Defender for a faster widget. See [README → Windows Defender note](README.md#windows-defender-note) for the exclusion command and trade-offs.

## Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `🌡 --°C` | OHM isn't running, its web server is off, or the host IP changed (DHCP lease) | Verify reachability: `Invoke-RestMethod http://192.168.1.185:8085/data.json`. Restart OHM / its Remote Web Server. If the IP moved, set `OHM_URL` (below) or give the host a reserved/static IP. |
| Widget is blank or shows a timeout | Node startup exceeded the widget timeout | Raise the timeout to 5000 ms, or add the Defender `node.exe` exclusion. |
| Shows raw codes like `\x1b[32m` instead of color | "Preserve colors" is off | Enable **Preserve colors** on the widget. |
| Temperature looks stale across quick renders | 2 s response cache (by design) | Expected — readings refresh every ~2 s. |
| Always one color regardless of temp | Misread thresholds | See [Color thresholds](#color-thresholds) — green only below 70 °C. |

## Pointing at a different server

The server URL defaults to `http://192.168.1.185:8085/data.json` and can be overridden with the `OHM_URL` environment variable (handy for testing or if you move OHM to another host):

```powershell
$env:OHM_URL = 'http://127.0.0.1:8085/data.json'
node C:\Users\Alec\Dev\personal\ccstatusline-scripts\scripts\cpu-temp.js < NUL
Remove-Item Env:\OHM_URL
```

**Caveat:** ccstatusline spawns the script via `execSync`, and there's no guarantee `OHM_URL` set in your shell reaches that child process. So the **hardcoded default is the primary mechanism** — if you permanently relocate OHM, prefer giving the host a reserved IP (or editing the default in `lib/monitor.js`) over relying on the env var. Treat `OHM_URL` as a testing/override convenience.

## Color thresholds

Each widget sets its own `thresholds: { yellow, red }` in its `scripts/*.js` config; the
shared runner in `lib/widget.js` colors green below yellow, yellow up to red, red at/above.
Tuned for a mobile Ryzen APU (temp idles ~58 °C rated to ~105 °C; power idles low, boosts to ~25 W):

| Widget | 🟢 Green | 🟡 Yellow | 🔴 Red |
| --- | --- | --- | --- |
| CPU temp | `< 70 °C` | `70–89 °C` | `≥ 90 °C` |
| CPU load | `< 70 %` | `70–89 %` | `≥ 90 %` |
| GPU load | `< 70 %` | `70–89 %` | `≥ 90 %` |
| CPU power | `< 20 W` | `20–29 W` | `≥ 30 W` |

Adjust the `thresholds` in the relevant script's config if your hardware runs cooler/hotter
or draws more/less power.
