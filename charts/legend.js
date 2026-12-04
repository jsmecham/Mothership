// A chart's legend: the page's list inside the chart, filled with an entry for
// each series, a swatch drawn as the series is drawn beside the series' label.
import { markerPath, markerShape } from './marker.js';
import { keyed, set, svg, text } from './svg.js';

/**
 * @typedef {object} LegendEntry
 * @property {string} id
 * @property {string} label
 * @property {number} ordinal The series' place among the chart's, from one:
 *   its color, its dash and its shape.
 * @property {'line' | 'bar' | 'marker'} kind What stands for the series: its
 *   line with its marker, a bar, or a marker alone.
 * @property {string | null} [fill] The fill of a bar that is hatched: the
 *   address of its pattern.
 */

/** The swatch's size, in CSS pixels. */
const WIDTH = 28;
const HEIGHT = 12;

/**
 * Fills the page's `<ul class="chart-legend">` (or `<ol>`) inside the chart,
 * where there is one, with an item per entry, in their order: a picture of the
 * series, hidden from a person who hears the label after it, and the label. An
 * item is kept from one filling to the next by its entry's id.
 *
 * @param {Element} chart
 * @param {ReadonlyArray<LegendEntry>} entries
 */
export function fillLegend(chart, entries) {
  const list = chart.querySelector('ul.chart-legend, ol.chart-legend');
  if (!list) {
    return;
  }
  const items = keyed(
    list,
    entries.map((entry) => entry.id),
    () => {
      const item = document.createElement('li');
      const swatch = svg('svg', 'chart-swatch');
      set(swatch, 'aria-hidden', 'true');
      set(swatch, 'viewBox', `0 0 ${WIDTH} ${HEIGHT}`);
      const group = svg('g');
      group.append(
        svg('path', 'chart-line'),
        svg('rect', 'chart-bar'),
        svg('path', 'chart-marker'),
      );
      swatch.append(group);
      item.append(swatch, document.createElement('span'));
      return item;
    },
  );
  entries.forEach((entry, index) => {
    const item = items[index];
    const group = item?.querySelector('g');
    const bar = group?.querySelector('rect');
    const [line, marker] = group?.querySelectorAll('path') ?? [];
    const label = item?.querySelector('span');
    if (!group || !bar || !line || !marker || !label) {
      return;
    }
    set(group, 'data-series', entry.id);
    set(group, 'data-ordinal', entry.ordinal);
    text(label, entry.label);
    set(line, 'd', entry.kind === 'line' ? `M1,${HEIGHT / 2}H${WIDTH - 1}` : null);
    set(
      marker,
      'd',
      entry.kind === 'bar'
        ? null
        : markerPath(markerShape(entry.ordinal), WIDTH / 2, HEIGHT / 2, 8),
    );
    const isBar = entry.kind === 'bar';
    set(bar, 'x', isBar ? 7 : null);
    set(bar, 'y', isBar ? 1 : null);
    set(bar, 'width', isBar ? WIDTH - 14 : 0);
    set(bar, 'height', isBar ? HEIGHT - 2 : 0);
    bar.style.fill = isBar ? (entry.fill ?? '') : '';
  });
}
