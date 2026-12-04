import { enhanceButtons } from './behaviors/button.js';
import { enhanceCheckboxes } from './behaviors/checkbox.js';
import { enhanceMenus } from './behaviors/menu.js';
import { enhanceNavigation } from './behaviors/navigation.js';
import { enhancePageControls } from './behaviors/page-control.js';
import { enhanceScrolling } from './behaviors/scrolling.js';
import { enhanceSheets } from './behaviors/sheet.js';
import { enhanceSidebars } from './behaviors/sidebar.js';
import { enhanceSliders } from './behaviors/slider.js';
import { enhanceTextFields } from './behaviors/text-field.js';
import { CopyButton } from './elements/copy-button.js';
import { SegmentGauge } from './elements/segment-gauge.js';
import { TimelineList } from './elements/timeline-list.js';

enhanceButtons();
enhanceCheckboxes();
enhanceMenus();
enhanceNavigation();
enhancePageControls();
enhanceScrolling();
enhanceSheets();
enhanceSidebars();
enhanceSliders();
enhanceTextFields();

CopyButton.define();
SegmentGauge.define();
TimelineList.define();
