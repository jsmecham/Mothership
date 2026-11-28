// The behaviors the docs site uses, linked on every page, and the coloring of
// its code samples. A site that wants every behavior links `mothership.js`
// instead.

import { enhanceButtons } from '../behaviors/button.js';
import { enhanceCheckboxes } from '../behaviors/checkbox.js';
import { enhanceMenus } from '../behaviors/menu.js';
import { enhancePageControls } from '../behaviors/page-control.js';
import { enhanceScrolling } from '../behaviors/scrolling.js';
import { enhanceSheets } from '../behaviors/sheet.js';
import { enhanceSliders } from '../behaviors/slider.js';
import { enhanceTextFields } from '../behaviors/text-field.js';
import { CopyButton } from '../elements/copy-button.js';
import { highlightCode } from './highlight.js';

enhanceButtons();
enhanceCheckboxes();
enhanceMenus();
enhancePageControls();
enhanceScrolling();
enhanceSheets();
enhanceSliders();
enhanceTextFields();

CopyButton.define();

highlightCode();
