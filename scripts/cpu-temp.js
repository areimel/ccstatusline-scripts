import { runWidget } from '../lib/widget.js';

// CPU package temperature. Prefer the "Package" sensor; fall back to Tctl/Tdie,
// then a "CPU Total" reading, then whatever the Temperatures group lists first.
runWidget({
  hardware: 'cpu',
  group: /temperature/i,
  sensor: [/package/i, /tctl|tdie/i, /cpu total/i],
  icon: '🌡',
  unit: '°C',
  thresholds: { yellow: 70, red: 90 },
});
