// The gauges in each of their modes and states.
/** @param {string} id */
const gauge = (id) =>
  /** @type {import('../../elements/segment-gauge.js').SegmentGauge} */ (
    document.getElementById(id)
  );

gauge('segments').segments = [
  { state: 'positive', fraction: 1 },
  { state: 'caution', fraction: 0.4 },
  { state: 'off', fraction: 0 },
  { state: 'waiting', fraction: 0 },
];
gauge('segments').center = '0:52';
gauge('one').segments = [{ state: 'positive', fraction: 1 }];
gauge('up').reading = { mark: 0.5, value: 0.8 };
gauge('up').center = '80%';
gauge('up').note = 'of 50%';
gauge('down').reading = { mark: 0.84, value: 0.5 };
gauge('down').center = '50%';
gauge('unknown').reading = { mark: 0.3, value: null };
