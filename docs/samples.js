// The data the docs site's samples of elements that draw data are given. Each
// sample is found by its id, on the page that shows it.

const timeline = document.getElementById('sample-timeline-list');
if (timeline) {
  /** @type {import('../elements/timeline-list.js').TimelineList} */ (timeline).entries = [
    { key: 'placed', time: '9:02', text: 'The order was placed.', tone: 'neutral' },
    { key: 'packed', time: '9:40', text: 'It was packed.', tone: 'positive' },
    { key: 'late', time: '11:15', text: 'The van left late.', tone: 'caution' },
    { key: 'due', time: '13:00', text: 'It is due at the door.', tone: 'pending' },
  ];
}
