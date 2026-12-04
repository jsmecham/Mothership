// A delivery's timeline, an entry in each tone.
const timeline = /** @type {import('../../elements/timeline-list.js').TimelineList} */ (
  document.getElementById('timeline')
);
timeline.entries = [
  { key: 'ordered', time: '9:02', text: 'The order was placed.', tone: 'neutral' },
  { key: 'packed', time: '9:40', text: 'The order was packed.', tone: 'positive' },
  { key: 'late', time: '11:15', text: 'The van left late.', tone: 'caution' },
  { key: 'missed', time: '13:30', text: 'Nobody was home to sign for it.', tone: 'destructive' },
  { key: 'again', time: '17:00', text: 'It is due again this evening.', tone: 'pending' },
];
