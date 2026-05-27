import { getMonitorData } from '../lib/monitor.js';

// Drain stdin without blocking — ccstatusline pipes Claude session JSON we don't need.
process.stdin.resume();
process.stdin.on('data', () => {});
process.stdin.on('error', () => {});

const RESET = '\x1b[0m';
const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const RED = '\x1b[31m';

main().catch(() => print(null));

async function main() {
  const data = await getMonitorData();
  print(findCpuPackageTemp(data));
}

function print(temp) {
  if (temp == null || !Number.isFinite(temp)) {
    process.stdout.write('🌡 --°C\n');
  } else {
    const rounded = Math.round(temp);
    const color = rounded >= 90 ? RED : rounded >= 70 ? YELLOW : GREEN;
    process.stdout.write(`${color}🌡 ${rounded}°C${RESET}\n`);
  }
  process.exit(0);
}

function findCpuPackageTemp(data) {
  if (!data) return null;
  // OHM /data.json shape: { Children: [ root ] }, root.Children = hardware nodes.
  // Each hardware has Children = sensor groups (e.g. "Temperatures"), whose Children are sensors.
  for (const hw of walkHardware(data)) {
    // OHM names the CPU node after the chip (e.g. "AMD Ryzen 5 3500U"), not "CPU",
    // so match the cpu icon first and fall back to common CPU-family names.
    const isCpu =
      hw.ImageURL === 'images_icon/cpu.png' ||
      /cpu|processor|ryzen|threadripper|epyc|intel|core\s*i\d|xeon/i.test(hw.Text ?? '');
    if (!isCpu) continue;
    const tempGroup = (hw.Children ?? []).find(c => /temperature/i.test(c.Text ?? ''));
    if (!tempGroup) continue;
    const sensors = tempGroup.Children ?? [];
    const pick =
      sensors.find(s => /package/i.test(s.Text ?? '')) ??
      sensors.find(s => /tctl|tdie/i.test(s.Text ?? '')) ??
      sensors.find(s => /cpu total/i.test(s.Text ?? '')) ??
      sensors[0];
    const value = parseSensorValue(pick?.Value);
    if (value != null) return value;
  }
  return null;
}

function* walkHardware(node) {
  if (!node || typeof node !== 'object') return;
  // A hardware node has Text and Children that include a Temperatures group.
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
