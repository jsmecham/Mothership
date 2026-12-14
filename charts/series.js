// What a chart is given to draw: points, the series they belong to, and what
// is marked on the plot beside them. Values are plain numbers; a time is an
// instant in epoch milliseconds. The module holds types alone.

/**
 * One value at one position, or a gap there: a point whose `y` is null, as
 * JSON writes a value that is missing, or a number that is not finite. A
 * series' line and its area break at a gap, and the table, the CSV and the
 * crosshair have the gap's position with no value of the series.
 *
 * @typedef {object} Point
 * @property {number} x
 * @property {number | null} y
 */

/**
 * A point that has a value: one that is no gap.
 *
 * @typedef {Point & { y: number }} ValuedPoint
 */

/**
 * How a series joins its points: straight segments, steps that hold a value
 * until the next, or a smooth curve through each that never passes beyond the
 * two values either side of it.
 *
 * @typedef {'line' | 'step' | 'smooth'} Shape
 */

/**
 * The shape of a marker: what tells one series from another where color does
 * not.
 *
 * @typedef {'circle' | 'square' | 'diamond' | 'triangle' | 'triangle-down' | 'plus'} MarkerShape
 */

/**
 * @typedef {object} Series
 * @property {string} id Unique within the chart; the series' group carries it
 *   as `data-series`.
 * @property {string} label The series' name in the table, the CSV, the end
 *   label and what the crosshair announces.
 * @property {ReadonlyArray<Point>} points In ascending order of `x`.
 * @property {Shape} [shape]
 * @property {boolean} [area] Whether the region between the line and the
 *   baseline is filled.
 * @property {MarkerShape} [marker] The shape of the series' marker, where the
 *   page does not want that of its place among the series.
 * @property {boolean} [listed] Whether the series is named in the table, the
 *   CSV, the legend and at the crosshair. Where false it is drawn alone, from
 *   values that stand for another series' own; listed where not given.
 */

/**
 * A horizontal line at one value: a threshold.
 *
 * @typedef {object} ReferenceLine
 * @property {string} id
 * @property {string} label
 * @property {number} y
 */

/**
 * A horizontal band between two values.
 *
 * @typedef {object} ReferenceBand
 * @property {string} id
 * @property {string} label
 * @property {number} from
 * @property {number} to
 */

/** @typedef {ReferenceLine | ReferenceBand} Reference */

/**
 * A shaded range of the horizontal axis: a period of interest. With `low` or
 * `high` it is a rectangle that reaches only so far down or up the vertical
 * axis.
 *
 * @typedef {object} Range
 * @property {string} id
 * @property {string} label
 * @property {number} from
 * @property {number} to
 * @property {number} [low]
 * @property {number} [high]
 * @property {string} [emphasis] A word the page styles the range by, carried as
 *   `data-emphasis` on its group; the chart gives it no meaning and draws the
 *   range the same with any word or none.
 */

/**
 * A mark at one point of the plot, with its label: an event.
 *
 * @typedef {object} Mark
 * @property {string} id
 * @property {string} label
 * @property {number} x
 * @property {number} y
 * @property {boolean} [drawLabel] Whether the label is drawn beside the mark;
 *   where false, the table alone names it. Drawn where not given.
 * @property {MarkerShape} [shape] A circle where none is given.
 */

/**
 * A closed interval of values, lowest first.
 *
 * @typedef {readonly [number, number]} Domain
 */

/**
 * How a value reads: a format the page gives.
 *
 * @typedef {(value: number) => string} Format
 */

/**
 * A value of one category, with the interval around it where it has one: an
 * estimate.
 *
 * @typedef {object} Interval
 * @property {number} value
 * @property {number} [low]
 * @property {number} [high]
 */

/**
 * A series of a chart of categories: a value, or none, for each category in
 * their order.
 *
 * @typedef {object} CategorySeries
 * @property {string} id
 * @property {string} label
 * @property {ReadonlyArray<Interval | null>} values
 */

/**
 * A value marked across a distribution, with its label: a mean, a quantile.
 *
 * @typedef {object} Statistic
 * @property {string} id
 * @property {string} label
 * @property {number} x
 */

/**
 * A mark on the horizontal axis at one position, with its label: an event
 * with no value.
 *
 * @typedef {object} AxisMark
 * @property {string} id
 * @property {string} label
 * @property {number} x
 */

export {};
