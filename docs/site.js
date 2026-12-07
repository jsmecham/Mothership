// The behaviors and elements the docs site uses, linked on every page, the
// coloring of its code samples and the data of its samples that draw data. A
// site that wants every behavior and element links `mothership.js` instead.

import { enhanceButtons } from '../behaviors/button.js';
import { enhanceCheckboxes } from '../behaviors/checkbox.js';
import { enhanceMenus } from '../behaviors/menu.js';
import { enhancePageControls } from '../behaviors/page-control.js';
import { enhanceScrolling } from '../behaviors/scrolling.js';
import { enhanceSheets } from '../behaviors/sheet.js';
import { enhanceSliders } from '../behaviors/slider.js';
import { enhanceTextFields } from '../behaviors/text-field.js';
import { enhanceTooltips } from '../behaviors/tooltip.js';
import { CategoryChart } from '../charts/category-chart.js';
import { DistributionChart } from '../charts/distribution-chart.js';
import { LineChart } from '../charts/line-chart.js';
import { SparkLine } from '../charts/spark-line.js';
import { AnchoredPopover } from '../elements/anchored-popover.js';
import { CopyButton } from '../elements/copy-button.js';
import { IntervalGrid } from '../elements/interval-grid.js';
import { RefreshControl } from '../elements/refresh-control.js';
import { SegmentGauge } from '../elements/segment-gauge.js';
import { TimelineList } from '../elements/timeline-list.js';
import { highlightCode } from './highlight.js';

enhanceButtons();
enhanceCheckboxes();
enhanceMenus();
enhancePageControls();
enhanceScrolling();
enhanceSheets();
enhanceSliders();
enhanceTextFields();
enhanceTooltips();

AnchoredPopover.define();
CopyButton.define();
IntervalGrid.define();
RefreshControl.define();
SegmentGauge.define();
TimelineList.define();

LineChart.define();
CategoryChart.define();
DistributionChart.define();
SparkLine.define();

highlightCode();

await import('./samples.js');
