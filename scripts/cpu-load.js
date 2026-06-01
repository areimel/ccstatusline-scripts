import { runWidget } from '../lib/widget.js';

// Total CPU load across all cores (OHM "CPU Total" under the Load group).
runWidget({
  hardware: 'cpu',
  group: /load/i,
  sensor: [/cpu total/i],
  icon: '🧠',
  unit: '%',
  thresholds: { yellow: 70, red: 90 },
});
