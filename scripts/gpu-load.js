import { runWidget } from '../lib/widget.js';

// GPU core load (OHM "GPU Core" under the Load group).
runWidget({
  hardware: 'gpu',
  group: /load/i,
  sensor: [/gpu core/i],
  icon: '🎮',
  unit: '%',
  thresholds: { yellow: 70, red: 90 },
});
