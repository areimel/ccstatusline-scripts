import { getMonitorData } from './monitor.js';

// Shared runner for every status-line widget. Each script in scripts/ is a thin
// config object; all the OHM-tree navigation, formatting, color thresholds, stdin
// draining, and the always-exit-0 contract live here once. See CLAUDE.md.

const RESET = '\x1b[0m';
const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const RED = '\x1b[31m';

// Hardware-node matchers keyed by config.hardware. OHM names a hardware node after
// the part (e.g. "AMD Ryzen 5 3500U", "AMD Radeon Graphics"), not "CPU"/"GPU", so
// match the icon first and fall back to common family names. The cpu/gpu predicates
// are mutually exclusive against the real node names on this machine.
const HARDWARE = {
  cpu: hw =>
    hw.ImageURL === 'images_icon/cpu.png' ||
    /cpu|processor|ryzen|threadripper|epyc|intel|core\s*i\d|xeon/i.test(hw.Text ?? ''),
  gpu: hw =>
    /(ati|nvidia)\.png/i.test(hw.ImageURL ?? '') ||
    /gpu|radeon|geforce|nvidia|graphics|ati/i.test(hw.Text ?? ''),
};

/**
 * Drive a single widget end-to-end. `config`:
 *   hardware:   'cpu' | 'gpu'        — which hardware node to read
 *   group:      RegExp              — sensor-group label (e.g. /load/i, /power/i)
 *   sensor:     RegExp[]            — sensor labels in priority order; first hit wins
 *   icon:       string             — leading glyph (e.g. '🧠')
 *   unit:       string             — trailing unit (e.g. '%', 'W', '°C')
 *   thresholds: { yellow, red }    — value cutoffs for color; omit for no coloring
 */
export function runWidget(config) {
  // Drain stdin without blocking — ccstatusline pipes Claude session JSON we don't need.
  process.stdin.resume();
  process.stdin.on('data', () => {});
  process.stdin.on('error', () => {});

  main(config).catch(() => emit(config, null));
}

async function main(config) {
  const data = await getMonitorData();
  emit(config, findSensor(data, config));
}

function emit({ icon, unit, thresholds }, value) {
  if (value == null || !Number.isFinite(value)) {
    process.stdout.write(`${icon} --${unit}\n`);
  } else {
    const rounded = Math.round(value);
    const color = pickColor(rounded, thresholds);
    process.stdout.write(`${color}${icon} ${rounded}${unit}${color ? RESET : ''}\n`);
  }
  process.exit(0);
}

function pickColor(value, thresholds) {
  if (!thresholds) return '';
  if (thresholds.red != null && value >= thresholds.red) return RED;
  if (thresholds.yellow != null && value >= thresholds.yellow) return YELLOW;
  return GREEN;
}

function findSensor(data, { hardware, group, sensor }) {
  if (!data) return null;
  const matchHardware = HARDWARE[hardware];
  // OHM /data.json shape: { Children: [ root ] }, root.Children = hardware nodes.
  // Each hardware has Children = sensor groups (e.g. "Load"), whose Children are sensors.
  for (const hw of walkHardware(data)) {
    if (!matchHardware(hw)) continue;
    const sensorGroup = (hw.Children ?? []).find(c => group.test(c.Text ?? ''));
    if (!sensorGroup) continue;
    const sensors = sensorGroup.Children ?? [];
    // Try each sensor regex in priority order, then fall back to the first sensor.
    let pick;
    for (const re of sensor) {
      pick = sensors.find(s => re.test(s.Text ?? ''));
      if (pick) break;
    }
    pick ??= sensors[0];
    const value = parseSensorValue(pick?.Value);
    if (value != null) return value;
  }
  return null;
}

function* walkHardware(node) {
  if (!node || typeof node !== 'object') return;
  // A hardware node has Text and Children that include the sensor groups.
  // The root and intermediate groupings also have Children — recurse into anything.
  if (Array.isArray(node.Children)) {
    for (const child of node.Children) {
      yield child;
      yield* walkHardware(child);
    }
  }
}

function parseSensorValue(value) {
  if (typeof value !== 'string') return null;
  const m = value.match(/-?\d+(\.\d+)?/);
  return m ? parseFloat(m[0]) : null;
}
