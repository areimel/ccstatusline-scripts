import { runWidget } from '../lib/widget.js';

// CPU package power draw in watts (OHM "CPU Package" under the Powers group).
// Thresholds tuned for this 15 W-TDP Ryzen APU (boosts to ~25 W under load).
runWidget({
  hardware: 'cpu',
  group: /power/i,
  sensor: [/cpu package/i],
  icon: '⚡',
  unit: 'W',
  thresholds: { yellow: 20, red: 30 },
});
